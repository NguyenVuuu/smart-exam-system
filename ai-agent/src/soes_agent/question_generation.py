import asyncio
import base64
import copy
import re
import unicodedata

from langchain_core.messages import HumanMessage, SystemMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from .contracts import QuestionDraftRequest
from .instruction_verification import extract_teacher_requirement, verify_instruction_fulfillment
from .materials import extract_source_bytes
from .performance import measure_stage
from .question_mixed_generation import generate_mixed_draft, is_mixed_schema
from .question_objective_grounding import generate_grounded_objective_draft, is_objective_only_schema
from .rag import retrieve_material


def _retrieval_query(prompt: str) -> str:
    """Use the teacher's topic, not the long output and validation instructions."""
    request = re.search(r"^Yêu cầu bổ sung[^\n]*?:\s*(.*)$", prompt, re.MULTILINE)
    if request and request.group(1).strip():
        return request.group(1).strip()
    return ""


async def _extract_sources(request: QuestionDraftRequest) -> tuple[list[tuple[str, str]], str, list[dict]]:
    if request.extraction:
        return [], "", [_original_part(part) for part in request.contents]

    async def convert(index: int, part) -> tuple[tuple[str, str] | None, dict | None]:
        if part.type == "text":
            return (part.text or "", "text/plain"), None
        if part.mime_type == "application/pdf":
            try:
                raw = base64.b64decode(part.data or "", validate=True)
                extracted = await asyncio.to_thread(extract_source_bytes, raw, "application/pdf")
                return (f"\n--- Tài liệu {index} ---\n{extracted}\n", "application/pdf"), None
            except (ValueError, UnicodeError):
                # Scanned PDFs need the model's native document reader.
                pass
        return None, _original_part(part)

    converted = await asyncio.gather(*(
        convert(index, part) for index, part in enumerate(request.contents, 1)
    ))
    text_sources: list[tuple[str, str]] = []
    media: list[dict] = []
    for text_item, part in converted:
        if text_item is not None:
            text_sources.append(text_item)
        if part is not None:
            media.append(part)
    retrieved_source = ""
    if text_sources:
        with measure_stage("question.retrieve", len(text_sources)):
            retrieved_source = await retrieve_material(
                "\n".join(text for text, _ in text_sources),
                _retrieval_query(request.prompt),
                title="Tài liệu môn học",
            )
    return text_sources, retrieved_source, media


async def _source_parts(request: QuestionDraftRequest) -> list[dict]:
    _text_sources, retrieved_source, media = await _extract_sources(request)
    if retrieved_source:
        media.insert(0, {"type": "text", "text": retrieved_source})
    return media


def _original_part(part) -> dict:
    return {"type": "text", "text": part.text} if part.type == "text" else {
        "type": "media", "data": part.data, "mime_type": part.mime_type,
    }


def _normalize_titles(questions: list[dict]) -> None:
    for q in questions:
        if isinstance(q, dict) and "title" in q and isinstance(q["title"], str):
            title = q["title"].strip()
            if len(title) > 200:
                q["title"] = title[:197].rsplit(" ", 1)[0] + "..." if " " in title[:197] else title[:197] + "..."


def _is_structurally_valid(q: dict, extraction: bool) -> bool:
    q_type = q.get("type")
    if q_type == "PROGRAMMING":
        if q.get("options"):
            return False
        if q.get("language") not in ("JAVA", "C", "CPP", "PYTHON"):
            return False
        test_cases = q.get("testCases")
        if not isinstance(test_cases, list) or not test_cases:
            return False
        if any(not isinstance(tc, dict) or not str(tc.get("expectedOutput") or "").strip() for tc in test_cases):
            return False
        public_count = sum(1 for tc in test_cases if not tc.get("isHidden"))
        hidden_count = len(test_cases) - public_count
        if public_count < 1 or (not extraction and not (2 <= hidden_count <= 4)):
            return False
        inputs = [str(tc.get("input") or "").replace("\r\n", "\n") for tc in test_cases]
        if len(set(inputs)) != len(inputs):
            return False
        if not extraction:
            content = str(q.get("content") or "").strip()
            title = str(q.get("title") or "").strip()
            if content == title or len(content) < 60:
                return False
        return True
    if q_type in ("SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"):
        options = q.get("options")
        if not isinstance(options, list) or not options:
            return False
        correct_count = sum(1 for opt in options if isinstance(opt, dict) and opt.get("isCorrect") is True)
        if q_type == "SINGLE_CHOICE" and (len(options) != 4 or correct_count != 1):
            return False
        if q_type == "MULTIPLE_CHOICE" and (not (4 <= len(options) <= 5) or correct_count < 2):
            return False
        if q_type == "TRUE_FALSE" and (len(options) != 2 or correct_count != 1):
            return False
    return True


async def _generate_batched_draft(
    model: ChatGoogleGenerativeAI,
    request: QuestionDraftRequest,
    parts: list[dict],
    source_evidence: str,
    requirement: str,
    target_count: int,
) -> dict:
    batch_count = (target_count + 9) // 10
    base_size, extra = divmod(target_count, batch_count)
    sizes = [base_size + (1 if i < extra else 0) for i in range(batch_count)]
    slots = asyncio.Semaphore(2)
    accepted: list[dict] = []
    seen_titles: set[str] = set()

    type_enum = (
        request.responseSchema.get("properties", {})
        .get("questions", {})
        .get("items", {})
        .get("properties", {})
        .get("type", {})
        .get("enum", [])
    )
    is_mixed = "PROGRAMMING" in type_enum and any(t != "PROGRAMMING" for t in type_enum)
    mixed_hint = (
        " Bắt buộc kết hợp cả câu trắc nghiệm (SINGLE_CHOICE/MULTIPLE_CHOICE/TRUE_FALSE) và bài PROGRAMMING "
        "(khoảng 70% trắc nghiệm, 30% lập trình nếu yêu cầu bổ sung không nêu tỷ lệ khác)."
        if is_mixed else ""
    )

    async def run_batch(size: int, note: str = "") -> list[dict]:
        schema = copy.deepcopy(request.responseSchema)
        schema["properties"]["questions"]["minItems"] = size
        schema["properties"]["questions"]["maxItems"] = size
        output_tool = {
            "name": "generate_questions",
            "description": "Return the requested exam question drafts.",
            "parameters": schema,
        }
        structured = model.with_structured_output(output_tool, method="function_calling")
        batch_prompt = (
            f"{request.prompt}\n\n"
            f"Lượt này hãy sinh ĐÚNG {size} câu hỏi mới, đa dạng và không trùng ý nhau.{mixed_hint} {note}"
        ).strip()
        batch_parts = [*parts[:-1], {"type": "text", "text": batch_prompt}]
        async with slots:
            with measure_stage("question.generate", size):
                result = await structured.ainvoke([
                    SystemMessage(content=request.systemInstruction),
                    HumanMessage(content=batch_parts),
                ])
            raw_questions = result.get("questions") if isinstance(result, dict) else None
            if not isinstance(raw_questions, list):
                return []
            questions = [q for q in raw_questions if isinstance(q, dict) and _is_structurally_valid(q, request.extraction)]
            if not questions:
                return []
            _normalize_titles(questions)
            with measure_stage("question.verify", len(questions)):
                verified = await verify_instruction_fulfillment(
                    model, requirement, questions, evidence=source_evidence,
                )
            return [q for idx, q in enumerate(questions) if idx in verified]

    def collect(batches: list[list[dict]]) -> None:
        for batch in batches:
            for q in batch:
                key = re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(q.get("title") or ""))).strip().casefold()
                if key and key in seen_titles:
                    continue
                if key:
                    seen_titles.add(key)
                accepted.append(q)

    collect(await asyncio.gather(*(run_batch(size) for size in sizes)))
    for _ in range(2):
        if len(accepted) >= target_count:
            break
        missing = target_count - len(accepted)
        repair_count = 1 if missing <= 8 else 2
        repair_size = min(10, (missing + repair_count - 1) // repair_count + 2)
        avoid = " | ".join(str(q.get("title") or "") for q in accepted)[:2000]
        note = f"Tránh trùng với các câu đã có: {avoid}" if avoid else ""
        collect(await asyncio.gather(*(run_batch(repair_size, note) for _ in range(repair_count))))
    if len(accepted) < target_count:
        raise ValueError("Generated questions did not satisfy the requested topic and quality checks")
    return {"questions": accepted[:target_count]}


async def generate_question_draft(model: ChatGoogleGenerativeAI, request: QuestionDraftRequest) -> dict:
    requirement = extract_teacher_requirement(request.prompt)
    is_objective, requested_count = is_objective_only_schema(request.responseSchema)
    is_mixed, mixed_count = is_mixed_schema(request.responseSchema)
    if not request.extraction and (is_objective or is_mixed):
        text_sources, retrieved_source, media = await _extract_sources(request)
        if text_sources:
            if is_objective:
                grounded = await generate_grounded_objective_draft(
                    model,
                    system_instruction=request.systemInstruction,
                    prompt=request.prompt,
                    requirement=requirement,
                    base_schema=request.responseSchema,
                    requested_count=requested_count,
                    text_sources=text_sources,
                    retrieved_source=retrieved_source,
                    media=media,
                )
            else:
                grounded = await generate_mixed_draft(
                    model,
                    system_instruction=request.systemInstruction,
                    prompt=request.prompt,
                    requirement=requirement,
                    base_schema=request.responseSchema,
                    total_count=mixed_count,
                    text_sources=text_sources,
                    retrieved_source=retrieved_source,
                    media=media,
                )
            if grounded is not None:
                return grounded
        parts = [*([{"type": "text", "text": retrieved_source}] if retrieved_source else []), *media]
    else:
        parts = await _source_parts(request)
    source_evidence = "\n".join(part.get("text", "") for part in parts if part.get("type") == "text")
    parts.append({"type": "text", "text": request.prompt})
    target_count = request.responseSchema.get("properties", {}).get("questions", {}).get("maxItems")
    if not request.extraction and isinstance(target_count, int) and target_count > 10:
        return await _generate_batched_draft(model, request, parts, source_evidence, requirement, target_count)
    output_tool = {
        "name": "generate_questions",
        "description": "Return the requested exam question drafts.",
        "parameters": request.responseSchema,
    }
    structured = model.with_structured_output(output_tool, method="function_calling")
    accepted: list[dict] = []
    seen_titles: set[str] = set()
    correction = ""
    for attempt in range(2):
        with measure_stage("question.generate"):
            result = await structured.ainvoke([
                SystemMessage(content=request.systemInstruction),
                HumanMessage(content=[*parts, *([{"type": "text", "text": correction}] if correction else [])]),
            ])
        if not isinstance(result, dict) or not isinstance(result.get("questions"), list):
            raise ValueError("Question model returned an invalid draft")
        questions = [q for q in result["questions"] if isinstance(q, dict) and _is_structurally_valid(q, request.extraction)]
        _normalize_titles(questions)
        with measure_stage("question.verify", len(questions)):
            verified = await verify_instruction_fulfillment(
                model, requirement, questions, evidence=source_evidence,
            )
        if questions and len(verified) == len(questions) and not accepted:
            if not request.extraction and isinstance(target_count, int) and len(questions) > target_count:
                result["questions"] = questions[:target_count]
            return result
        for idx, q in enumerate(questions):
            if idx not in verified or not isinstance(q, dict):
                continue
            key = re.sub(r"\s+", " ", unicodedata.normalize("NFC", str(q.get("title") or ""))).strip().casefold()
            if key and key in seen_titles:
                continue
            if key:
                seen_titles.add(key)
            accepted.append(q)
        if not request.extraction and isinstance(target_count, int) and len(accepted) >= target_count:
            return {"questions": accepted[:target_count]}
        if attempt == 0:
            rejected = ", ".join(str(index + 1) for index in range(len(questions)) if index not in verified)
            avoid = " | ".join(str(q.get("title") or "") for q in accepted)[:1500]
            correction = (f"Yêu cầu sửa bắt buộc: câu {rejected} ở bản trước chưa bám sát yêu cầu bổ sung "
                          "hoặc chưa đủ chính xác về nội dung/đáp án. Hãy thay bằng câu mới tập trung trực tiếp "
                          "vào đúng yêu cầu; tự kiểm tra độc lập đáp án, lời giải và test case trước khi trả. "
                          + (f"Tránh trùng với các câu đã giữ: {avoid}. " if avoid else "")
                          + "Giữ đúng số lượng, dạng câu và schema đã cấu hình.")
            continue
    raise ValueError("Generated questions did not satisfy the requested topic and quality checks")
