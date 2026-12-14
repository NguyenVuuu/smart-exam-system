import asyncio
import copy
import re
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field, ValidationError

from .instruction_verification import verify_instruction_fulfillment
from .performance import measure_stage
from .question_objective_grounding import generate_grounded_objective_draft

_OBJ_KEYWORDS = (
    r"trắc\s*nghiệm|trac\s*nghiem|lý\s*thuyết|ly\s*thuyet|đúng\s*sai|dung\s*sai|"
    r"mcqs?|multiple[\s-]*choice|single[\s-]*choice|true[\s/]*false"
)
_PROG_KEYWORDS = (
    r"lập\s*trình|lap\s*trinh|viết\s*code|viet\s*code|viết\s*hàm|viet\s*ham|"
    r"viết\s*chương\s*trình|viet\s*chuong\s*trinh|coding|programming|code"
)
_UNIT = r"(?:câu(?:\s*hỏi)?|bài(?:\s*(?:tập|toán))?|questions?|problems?)?"


class MixedSplitPlan(BaseModel):
    objectiveCount: int = Field(ge=0)
    programmingCount: int = Field(ge=0)


def is_mixed_schema(schema: dict[str, Any]) -> tuple[bool, int]:
    """Return (True, requested_count) when schema allows both objective and PROGRAMMING types."""
    questions_prop = schema.get("properties", {}).get("questions", {})
    items = questions_prop.get("items")
    if not isinstance(items, dict):
        return False, 0
    props = items.get("properties")
    if not isinstance(props, dict):
        return False, 0
    type_enum = props.get("type", {}).get("enum")
    max_items = questions_prop.get("maxItems")
    if not isinstance(type_enum, list) or not isinstance(max_items, int) or max_items < 1:
        return False, 0
    has_programming = "PROGRAMMING" in type_enum
    has_objective = any(item != "PROGRAMMING" for item in type_enum)
    return (has_programming and has_objective), max_items


def _extract_regex_split(total_count: int, requirement: str) -> tuple[int, int] | None:
    text = requirement.casefold()
    obj_matches = [int(m.group(1)) for m in re.finditer(rf"\b(\d+)\s*{_UNIT}\s*(?:{_OBJ_KEYWORDS})\b", text)]
    prog_matches = [int(m.group(1)) for m in re.finditer(rf"\b(\d+)\s*{_UNIT}\s*(?:{_PROG_KEYWORDS})\b", text)]
    obj = obj_matches[-1] if obj_matches else None
    prog = prog_matches[-1] if prog_matches else None
    if obj is not None and prog is not None and obj + prog == total_count:
        return obj, prog
    if obj is not None and prog is None and 0 <= obj <= total_count:
        return obj, total_count - obj
    if prog is not None and obj is None and 0 <= prog <= total_count:
        return total_count - prog, prog
    return None


def _mentions_question_mix(requirement: str) -> bool:
    text = requirement.casefold()
    return bool(re.search(rf"{_OBJ_KEYWORDS}|{_PROG_KEYWORDS}|tỉ\s*lệ|tỷ\s*lệ|phần\s*lớn|một\s*nửa|còn\s*lại", text))


async def resolve_mixed_split(model, total_count: int, requirement: str) -> tuple[int, int]:
    """Resolve (objective_count, programming_count) from natural-language teacher requirement."""
    if total_count <= 1:
        if requirement and re.search(_PROG_KEYWORDS, requirement, re.IGNORECASE) and not re.search(
            _OBJ_KEYWORDS, requirement, re.IGNORECASE
        ):
            return 0, total_count
        return total_count, 0

    cleaned = requirement.strip()
    if cleaned:
        exact = _extract_regex_split(total_count, cleaned)
        if exact is not None:
            return exact
        if _mentions_question_mix(cleaned):
            try:
                planner = model.with_structured_output(MixedSplitPlan.model_json_schema(), method="json_schema")
                raw = await planner.ainvoke([
                    ("system",
                     "Phân tích yêu cầu giảng viên để chia tổng số câu hỏi thành 2 loại: "
                     "objectiveCount (trắc nghiệm/lý thuyết) và programmingCount (lập trình/viết code). "
                     f"Bắt buộc objectiveCount + programmingCount = {total_count}. "
                     "Nếu người dùng không nói rõ tỷ lệ, ưu tiên khoảng 70% trắc nghiệm và 30% lập trình."),
                    ("human", f"Tổng số câu: {total_count}\nYêu cầu giảng viên: {cleaned}"),
                ])
                plan = MixedSplitPlan.model_validate(raw)
                if plan.objectiveCount + plan.programmingCount == total_count:
                    return plan.objectiveCount, plan.programmingCount
                clamped_obj = min(total_count, max(0, plan.objectiveCount))
                return clamped_obj, total_count - clamped_obj
            except (ValidationError, TypeError, ValueError):
                pass

    prog_count = max(1, round(total_count * 0.3))
    return total_count - prog_count, prog_count


def _build_sub_schema(base_schema: dict[str, Any], count: int, *, programming_only: bool) -> dict[str, Any]:
    schema = copy.deepcopy(base_schema)
    questions_prop = schema["properties"]["questions"]
    questions_prop["minItems"] = count
    questions_prop["maxItems"] = count
    items = questions_prop["items"]
    props = items["properties"]
    type_enum = props["type"]["enum"]
    if programming_only:
        props["type"]["enum"] = ["PROGRAMMING"]
        props.pop("sourceLocation", None)
        if isinstance(items.get("required"), list):
            items["required"] = [field for field in items["required"] if field != "sourceLocation"]
    else:
        props["type"]["enum"] = [t for t in type_enum if t != "PROGRAMMING"]
        for field in ("content", "language", "timeLimitMs", "memoryLimitMb", "maxCodeSizeKb", "testCases", "referenceSolution"):
            props.pop(field, None)
        if isinstance(items.get("required"), list):
            omitted = {"content", "language", "timeLimitMs", "memoryLimitMb", "maxCodeSizeKb", "testCases", "referenceSolution"}
            items["required"] = [field for field in items["required"] if field not in omitted]
    return schema


def _ensure_objective_defaults(question: dict[str, Any]) -> dict[str, Any]:
    return {
        **question,
        "content": question.get("content") or question.get("title") or "",
        "language": None,
        "timeLimitMs": 2000,
        "memoryLimitMb": 256,
        "maxCodeSizeKb": 256,
        "testCases": [],
    }


def _is_valid_programming(q: dict[str, Any]) -> bool:
    if q.get("type") != "PROGRAMMING" or q.get("options"):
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
    if public_count < 1 or not (2 <= hidden_count <= 4):
        return False
    inputs = [str(tc.get("input") or "").replace("\r\n", "\n") for tc in test_cases]
    if len(set(inputs)) != len(inputs):
        return False
    content = str(q.get("content") or "").strip()
    title = str(q.get("title") or "").strip()
    return content != title and len(content) >= 60


async def _generate_programming_branch(
    model,
    *,
    system_instruction: str,
    prompt: str,
    requirement: str,
    base_schema: dict[str, Any],
    prog_count: int,
    retrieved_source: str,
    media: list[dict[str, Any]],
    model_slots: asyncio.Semaphore,
) -> list[dict[str, Any]]:
    sub_schema = _build_sub_schema(base_schema, prog_count, programming_only=True)
    output_tool = {
        "name": "generate_questions",
        "description": "Return the requested programming question drafts.",
        "parameters": sub_schema,
    }
    structured = model.with_structured_output(output_tool, method="function_calling")
    base_parts = [*([{"type": "text", "text": retrieved_source}] if retrieved_source else []), *media]
    branch_prompt = (
        f"{prompt}\n\n"
        f"NHIỆM VỤ RIÊNG CHO NHÁNH LẬP TRÌNH: Chỉ sinh ĐÚNG {prog_count} bài LẬP TRÌNH (type = PROGRAMMING), "
        "không sinh câu trắc nghiệm ở lượt này. Mỗi bài phải giải quyết một bài toán thuật toán khác nhau."
    )
    accepted: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    correction = ""
    for attempt in range(2):
        async with model_slots:
            with measure_stage("question.generate", prog_count):
                result = await structured.ainvoke([
                    SystemMessage(content=system_instruction),
                    HumanMessage(content=[
                        *base_parts,
                        {"type": "text", "text": branch_prompt},
                        *([{"type": "text", "text": correction}] if correction else []),
                    ]),
                ])
            raw_questions = result.get("questions") if isinstance(result, dict) else None
            if not isinstance(raw_questions, list):
                continue
            valid = [q for q in raw_questions if isinstance(q, dict) and _is_valid_programming(q)]
            for q in valid:
                q.pop("sourceLocation", None)
                if isinstance(q.get("title"), str) and len(q["title"].strip()) > 200:
                    t = q["title"].strip()
                    q["title"] = t[:197].rsplit(" ", 1)[0] + "..." if " " in t[:197] else t[:197] + "..."
            with measure_stage("question.verify", len(valid)):
                verified = await verify_instruction_fulfillment(
                    model, requirement, valid, evidence=retrieved_source,
                )
            for idx, q in enumerate(valid):
                if idx not in verified:
                    continue
                key = str(q.get("title") or "").strip().casefold()
                if key and key in seen_titles:
                    continue
                if key:
                    seen_titles.add(key)
                accepted.append(q)
        if len(accepted) >= prog_count:
            return accepted[:prog_count]
        if attempt == 0:
            missing = prog_count - len(accepted)
            avoid = " | ".join(str(q.get("title") or "") for q in accepted)[:1200]
            correction = (
                f"Còn thiếu {missing} bài PROGRAMMING hợp lệ. Hãy sinh bài mới hoàn toàn, "
                "đủ 1 test công khai và 2-4 test ẩn không trùng input, không để trống expectedOutput"
                + (f", tránh trùng với: {avoid}." if avoid else ".")
            )
    raise ValueError("Generated programming questions did not satisfy requirements")


async def _fallback_objective_fill(
    model,
    *,
    system_instruction: str,
    prompt: str,
    requirement: str,
    obj_schema: dict[str, Any],
    missing: int,
    avoid_titles: list[str],
    retrieved_source: str,
    media: list[dict[str, Any]],
    model_slots: asyncio.Semaphore,
) -> list[dict[str, Any]]:
    sub_schema = copy.deepcopy(obj_schema)
    sub_schema["properties"]["questions"]["minItems"] = missing
    sub_schema["properties"]["questions"]["maxItems"] = missing
    output_tool = {
        "name": "generate_questions",
        "description": "Return fallback objective question drafts.",
        "parameters": sub_schema,
    }
    structured = model.with_structured_output(output_tool, method="function_calling")
    base_parts = [*([{"type": "text", "text": retrieved_source}] if retrieved_source else []), *media]
    avoid = " | ".join(avoid_titles)[:1500]
    fill_prompt = (
        f"{prompt}\n\n"
        f"Sinh ĐÚNG {missing} câu TRẮC NGHIỆM khác nhau từ tài liệu"
        + (f", tránh trùng với: {avoid}" if avoid else "")
    )
    async with model_slots:
        with measure_stage("question.generate", missing):
            result = await structured.ainvoke([
                SystemMessage(content=system_instruction),
                HumanMessage(content=[*base_parts, {"type": "text", "text": fill_prompt}]),
            ])
        raw_questions = result.get("questions") if isinstance(result, dict) else None
        if not isinstance(raw_questions, list):
            return []
        candidates = [q for q in raw_questions if isinstance(q, dict)]
        with measure_stage("question.verify", len(candidates)):
            verified = await verify_instruction_fulfillment(
                model, requirement, candidates, evidence=retrieved_source,
            )
        return [q for idx, q in enumerate(candidates) if idx in verified][:missing]


async def generate_mixed_draft(
    model,
    *,
    system_instruction: str,
    prompt: str,
    requirement: str,
    base_schema: dict[str, Any],
    total_count: int,
    text_sources: list[tuple[str, str]],
    retrieved_source: str,
    media: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Split mixed ALL generation into grounded objective branch and creative programming branch."""
    obj_count, prog_count = await resolve_mixed_split(model, total_count, requirement)
    shared_slots = asyncio.Semaphore(2)
    tasks = []
    obj_schema = _build_sub_schema(base_schema, obj_count, programming_only=False) if obj_count > 0 else None

    if obj_count > 0 and obj_schema is not None:
        obj_prompt = (
            f"{prompt}\n\n"
            f"NHIỆM VỤ RIÊNG CHO NHÁNH TRẮC NGHIỆM: Chỉ sinh ĐÚNG {obj_count} câu TRẮC NGHIỆM "
            "(SINGLE_CHOICE / MULTIPLE_CHOICE / TRUE_FALSE), không sinh bài lập trình."
        )
        tasks.append(generate_grounded_objective_draft(
            model,
            system_instruction=system_instruction,
            prompt=obj_prompt,
            requirement=requirement,
            base_schema=obj_schema,
            requested_count=obj_count,
            text_sources=text_sources,
            retrieved_source=retrieved_source,
            media=media,
            model_slots=shared_slots,
            allow_partial=True,
        ))

    if prog_count > 0:
        tasks.append(_generate_programming_branch(
            model,
            system_instruction=system_instruction,
            prompt=prompt,
            requirement=requirement,
            base_schema=base_schema,
            prog_count=prog_count,
            retrieved_source=retrieved_source,
            media=media,
            model_slots=shared_slots,
        ))

    results = await asyncio.gather(*tasks)
    combined: list[dict[str, Any]] = []
    idx = 0
    if obj_count > 0 and obj_schema is not None:
        obj_result = results[idx]
        idx += 1
        if obj_result is None:
            return None
        obj_questions = [_ensure_objective_defaults(q) for q in obj_result["questions"]]
        if len(obj_questions) < obj_count:
            filled = await _fallback_objective_fill(
                model,
                system_instruction=system_instruction,
                prompt=prompt,
                requirement=requirement,
                obj_schema=obj_schema,
                missing=obj_count - len(obj_questions),
                avoid_titles=[str(q.get("title") or "") for q in obj_questions],
                retrieved_source=retrieved_source,
                media=media,
                model_slots=shared_slots,
            )
            obj_questions.extend(_ensure_objective_defaults(q) for q in filled)
        combined.extend(obj_questions[:obj_count])
    if prog_count > 0:
        combined.extend(results[idx][:prog_count])
    if len(combined) < total_count:
        raise ValueError("Generated mixed questions did not satisfy requirements")
    return {"questions": combined[:total_count]}
