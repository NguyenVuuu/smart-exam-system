import asyncio
import logging
import re
from collections import Counter

from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import ValidationError

from .contracts import ProgrammingPracticeDraft, ProgrammingPracticeQuestion, ProgrammingPracticeRequest
from .language import detect_requested_language
from .materials import extract_material, source_location
from .rag import retrieve_material
from .practice import is_document_meta_question, normalize
from .practice_evidence import batch_evidence, evidence_passages, is_table_of_contents_entry
from .instruction_verification import verify_instruction_fulfillment
from .performance import measure_stage
from .web_retrieval import retrieve_programming_web

logger = logging.getLogger(__name__)

_EMBEDDED_IO_EXAMPLE_RE = re.compile(
    r"(?:\r?\n)+\s*(?:#{1,4}\s*)?(?:\*{0,2}(?:ví\s*dụ(?:\s*(?:mẫu|minh\s*họa))?|sample\s*i/o|example)\s*:?\*{0,2}\s*(?:\r?\n)+\s*)?"
    r"(?:#{1,4}\s*)?\*{0,2}(?:sample\s+input|ví\s*dụ\s*đầu\s*vào|input|đầu\s*vào\s*mẫu)\s*:\*{0,2}"
    r"[\s\S]*?"
    r"(?:#{1,4}\s*)?\*{0,2}(?:sample\s+output|ví\s*dụ\s*đầu\s*ra|output|đầu\s*ra\s*mẫu)\s*:\*{0,2}[\s\S]*$",
    re.IGNORECASE,
)


def normalize_stem_headings(stem: str) -> str:
    """Fix minor LLM typos or stray non-Vietnamese tokens in Markdown section headings."""
    stem = re.sub(
        r"^(#{1,4}\s*)Định\s+dạng[^\r\n]*?(?:\(\s*Input\s*\)|\bInput\b)\s*:?\s*$",
        r"\1Định dạng đầu vào (Input)",
        stem,
        flags=re.IGNORECASE | re.MULTILINE,
    )
    stem = re.sub(
        r"^(#{1,4}\s*)Định\s+dạng[^\r\n]*?(?:\(\s*Output\s*\)|\bOutput\b)\s*:?\s*$",
        r"\1Định dạng đầu ra (Output)",
        stem,
        flags=re.IGNORECASE | re.MULTILINE,
    )
    return stem


def strip_embedded_io_example(stem: str) -> str:
    """Remove trailing Input/Output example blocks already displayed separately from testCases[0]."""
    cleaned = _EMBEDDED_IO_EXAMPLE_RE.sub("", stem).rstrip()
    result = cleaned if len(cleaned) >= 40 else stem.strip()
    return normalize_stem_headings(result)


def normalize_io_text(text: str, *, strip_all: bool = False) -> str:
    """Decode literal escaped newlines/tabs from LLM JSON output and remove trailing newlines."""
    decoded = (
        text.replace("\\r\\n", "\n")
        .replace("\\n", "\n")
        .replace("\\t", "\t")
        .replace("\r\n", "\n")
    )
    return decoded.strip() if strip_all else decoded.rstrip()


_MALFORMED_USING_RE = re.compile(r"^(\s*)#\s*(using\b.*)$", re.MULTILINE)
_MALFORMED_INCLUDE_RE = re.compile(
    r"^(\s*)#(?!include\b|define\b|ifdef\b|ifndef\b|if\b|elif\b|else\b|endif\b|pragma\b|undef\b|using\b)"
    r"([a-zA-Z0-9_./+]+)>?\s*$",
    re.MULTILINE,
)


def normalize_code_text(code: str, language: str = "") -> str:
    """Decode literal escaped newlines/tabs and fix malformed C/C++ directives."""
    cleaned = code.replace("\r\n", "\n")
    if "\n" not in cleaned and "\\n" in cleaned:
        cleaned = (
            cleaned.replace("\\r\\n", "\n")
            .replace("\\n", "\n")
            .replace("\\t", "\t")
            .replace('\\"', '"')
        )
    if language in ("C", "CPP"):
        cleaned = _MALFORMED_USING_RE.sub(r"\1\2", cleaned)
        cleaned = _MALFORMED_INCLUDE_RE.sub(r"\1#include <\2>", cleaned)
    return cleaned


def add_standard_imports(question: ProgrammingPracticeQuestion) -> ProgrammingPracticeQuestion:
    """Ensure starterCode and referenceSolution include common standard-library imports."""
    starter = normalize_code_text(question.starterCode, question.language)
    reference = normalize_code_text(question.referenceSolution, question.language)
    code = f"{starter}\n{reference}"
    if question.language == "JAVA":
        def ensure_java(src: str) -> str:
            imports = []
            needed = set(re.findall(r"\b(Scanner|Arrays|Collections|ArrayList|List|Map|Set|HashMap|HashSet|Queue|Deque)\b", code))
            if needed and "import java.util.*;" not in src:
                existing = set(re.findall(r"import\s+java\.util\.(\w+)\s*;", src))
                imports.extend(f"import java.util.{name};" for name in sorted(needed - existing))
            if "BigInteger" in code and "import java.math.BigInteger;" not in src:
                imports.append("import java.math.BigInteger;")
            return "\n".join([*imports, src.lstrip()]) if imports else src
        starter, reference = ensure_java(starter), ensure_java(reference)
    elif question.language == "C":
        mapping = ((r"\b(printf|scanf|puts|gets|fgets|FILE|EOF)\b", "stdio.h"),
                   (r"\b(strlen|strcmp|strcpy|strcat|memcpy|memset|strtok)\b", "string.h"),
                   (r"\b(malloc|calloc|realloc|free|abs|atoi|qsort)\b", "stdlib.h"),
                   (r"\b(sqrt|pow|ceil|floor|round)\b", "math.h"))
        def ensure_c(src: str) -> str:
            headers = [f"#include <{h}>" for pat, h in mapping if re.search(pat, code) and f"#include <{h}>" not in src]
            return "\n".join([*headers, src.lstrip()]) if headers else src
        starter, reference = ensure_c(starter), ensure_c(reference)
    elif question.language == "CPP":
        mapping = ((r"\b(cin|cout|cerr|endl)\b", "iostream"),
                   (r"\b(fixed|setprecision|setw)\b", "iomanip"),
                   (r"\b(stringstream|istringstream|ostringstream)\b", "sstream"),
                   (r"\b(sort|reverse|find|count|lower_bound|upper_bound|min|max)\s*\(", "algorithm"),
                   (r"\b(accumulate)\s*\(", "numeric"),
                   (r"\b(vector)\b", "vector"), (r"\b(string|getline|to_string)\b", "string"),
                   (r"\b(queue|priority_queue)\b", "queue"), (r"\b(stack)\b", "stack"),
                   (r"\b(set)\b", "set"), (r"\b(map)\b", "map"),
                   (r"\b(sqrt|pow|abs|ceil|floor|round)\s*\(", "cmath"))
        def ensure_cpp(src: str) -> str:
            headers = [f"#include <{h}>" for pat, h in mapping if re.search(pat, code) and f"#include <{h}>" not in src]
            return "\n".join([*headers, src.lstrip()]) if headers else src
        starter, reference = ensure_cpp(starter), ensure_cpp(reference)
    return question.model_copy(update={"starterCode": starter, "referenceSolution": reference})


def review_programming_questions(questions: list[ProgrammingPracticeQuestion], source: str,
                                 request: ProgrammingPracticeRequest) -> tuple[list[ProgrammingPracticeQuestion], Counter]:
    source_text = normalize(source)
    excluded_stems = {normalize(stem) for stem in request.excludedStems}
    accepted: list[ProgrammingPracticeQuestion] = []
    stems: set[str] = set()
    issues: Counter = Counter()
    for question in questions:
        stem = normalize(question.stem)
        if stem in stems or stem in excluded_stems:
            issues["Duplicate programming practice question"] += 1
        elif is_document_meta_question(question.stem):
            issues["Programming practice question asks about document structure"] += 1
        elif question.language != request.language:
            issues["Programming practice language mismatch"] += 1
        elif normalize(question.supportQuote) not in source_text or is_table_of_contents_entry(question.supportQuote):
            issues["Programming practice source quote is invalid"] += 1
        elif len({test.input for test in question.testCases}) != len(question.testCases):
            issues["Programming practice test inputs are duplicated"] += 1
        else:
            stems.add(stem)
            accepted.append(question)
    return accepted, issues


def parse_candidates(response: object, evidence: dict[str, str]) -> list[ProgrammingPracticeQuestion]:
    if not isinstance(response, dict) or not isinstance(response.get("questions"), list):
        logger.warning("Programming practice response is malformed type=%s", type(response).__name__)
        return []
    candidates = []
    for item in response["questions"]:
        try:
            question = ProgrammingPracticeQuestion.model_validate(item)
        except ValidationError as exc:
            logger.warning("Programming practice candidate schema rejected fields=%s",
                           [(error["loc"], error["type"]) for error in exc.errors()])
            continue
        quote = evidence.get(question.supportQuote.strip().upper())
        normalized_tests = [
            test.model_copy(update={
                "input": normalize_io_text(test.input),
                "expectedOutput": normalize_io_text(test.expectedOutput, strip_all=True) or test.expectedOutput.strip(),
            })
            for test in question.testCases
        ]
        updates: dict[str, object] = {
            "stem": strip_embedded_io_example(question.stem),
            "testCases": normalized_tests,
        }
        if quote:
            updates["supportQuote"] = quote
        candidates.append(question.model_copy(update=updates))
    return candidates


async def generate_programming_practice(model: ChatGoogleGenerativeAI,
                                        request: ProgrammingPracticeRequest) -> ProgrammingPracticeDraft:
    try:
        full_source = await asyncio.to_thread(extract_material, request.material)
    except ValueError:
        full_source = ""
    query = request.instruction or request.material.title
    web_text = ""
    web_urls: list[str] = []
    with measure_stage("programming.retrieve"):
        if full_source and len(full_source.strip()) >= 300:
            material_source = await retrieve_material(full_source, query, title=request.material.title)
            web_source = ""
        else:
            (web_text, web_urls), material_source = await asyncio.gather(
                retrieve_programming_web(query, request.language, getattr(model, "model", "gemini-3.5-flash-lite")),
                retrieve_material(full_source, query, title=request.material.title) if full_source else asyncio.sleep(0, result=""),
            )
            web_source = await retrieve_material(web_text, query, title="Programming web evidence") if web_text else ""
    source = "\n\n".join(filter(None, [web_source, material_source]))
    passages = evidence_passages(source)
    if not passages:
        default_topic = query or request.material.title or "Lập trình"
        passages = [f"Chủ đề thực hành {request.language}: {default_topic}. Luyện tập tư duy thuật toán, cấu trúc dữ liệu và xử lý bài toán console."]
        source = passages[0]

    # Gemini rejects the nested test-case schema in json_schema mode; tool calling accepts it.
    structured = model.with_structured_output(ProgrammingPracticeDraft.model_json_schema(), method="function_calling")
    lang = detect_requested_language(request.instruction)
    model_slots = asyncio.Semaphore(4)
    batch_count = max(1, (request.count + 4) // 5)
    candidates: list[ProgrammingPracticeQuestion] = []
    rejected_stems: list[str] = []

    async def generate_batch(size: int, index: int, previous: list[ProgrammingPracticeQuestion]) -> list[ProgrammingPracticeQuestion]:
        evidence = batch_evidence(passages, index % batch_count, batch_count,
                                  {question.supportQuote for question in previous})
        source_message = "\n".join(f"{key}: {value}" for key, value in evidence.items())
        existing = " | ".join([
            *request.excludedStems,
            *(question.stem for question in previous),
            *rejected_stems,
        ])[:4000]
        output_lang_rule = (
            "Write every problem statement (stem) and algorithm explanation in clear, natural English (even if the source text is in another language). "
            "Format `stem` in clean Markdown with exactly 4 sections:\n"
            "### Problem Description\n(clear statement of what to solve)\n"
            "### Input Format\n(exact lines read from stdin)\n"
            "### Output Format\n(exact stdout format, casing, and decimal precision)\n"
            "### Constraints\n(plain bounds like `1 <= n <= 1000`, no complex LaTeX)\n"
            if lang == "en" else
            "Viết đề bài (stem) và giải thích thuật toán bằng tiếng Việt có dấu đầy đủ. "
            "Trình bày `stem` bằng Markdown chuẩn gồm đúng 4 đề mục rõ ràng:\n"
            "### Mô tả bài toán\n(nêu rõ yêu cầu bài toán cần giải quyết)\n"
            "### Định dạng đầu vào (Input)\n(mô tả rõ từng dòng dữ liệu đọc từ stdin)\n"
            "### Định dạng đầu ra (Output)\n(mô tả chính xác định dạng kết quả in ra stdout, chữ hoa/thường, số chữ số thập phân nếu có)\n"
            "### Ràng buộc\n(ghi giới hạn số học đơn giản như `1 <= n <= 1000`, không dùng LaTeX phức tạp)\n"
        )
        messages = [
            ("system", "Tạo bài luyện viết chương trình dựa trên kiến thức tài liệu và tri thức thuật toán chuẩn. "
             + output_lang_rule +
             "Dùng dấu ngoặc kép thường \", tuyệt đối không escape thành \\\". "
             "Mỗi bài phải độc lập, stem dài ít nhất 80 ký tự, không hỏi về tài liệu, chương hoặc trang; "
             "TUYỆT ĐỐI KHÔNG chèn mục `### Ví dụ mẫu` hay khối ví dụ Input/Output vào trong `stem` vì giao diện đã tự hiển thị ví dụ từ `testCases[0]`. "
             "Yêu cầu của người học là ràng buộc trọng tâm: mọi bài phải tập trung trực tiếp vào đúng chủ đề/kỹ thuật đó. "
             "Tài liệu cung cấp phạm vi kiến thức; hãy tự do vận dụng tư duy thuật toán để thiết kế các bài toán phong phú, đa dạng xoay quanh chủ đề. "
             "Với yêu cầu ngắn như 'vòng lặp' hay 'mảng', hãy tạo bài mà lời giải thực sự cần dùng cấu trúc đó. "
             "referenceSolution là chương trình hoàn chỉnh đọc stdin và ghi stdout, không đọc tệp hoặc mạng. "
             "starterCode chỉ là khung, không chứa lời giải. "
             "explanation BẮT BUỘC nêu ý tưởng giải, các bước xử lý cụ thể (khai báo biến, cách đọc stdin, duyệt vòng lặp/mảng, điều kiện rẽ nhánh, cách in stdout) và độ phức tạp; TUYỆT ĐỐI KHÔNG chỉ nhắc lại đề bài. "
             "Tạo 2-3 test case có input nằm trong ràng buộc, khác nhau, gồm trường hợp biên; ưu tiên dữ liệu gọn, rõ ràng để tính toán chuẩn xác. "
             "BẮT BUỘC mọi `input` và `expectedOutput` trong `testCases` CHỈ dùng ký tự ASCII không dấu (tuyệt đối KHÔNG dùng tiếng Việt có dấu trong test case để tránh sai lệch chỉ số byte UTF-8 trong C/C++). "
             "BẮT BUỘC tự kiểm chứng từng expectedOutput bằng cách chạy tay từng bước theo đúng thuật toán của referenceSolution trên từng input trước khi trả về "
             "(kiểm tra thật kỹ chỉ số 0-based, phép đếm, tổng, trung bình, làm tròn số thập phân, định dạng stdout và chữ hoa/thường); "
             "không thêm khoảng trắng thừa và không viết ký tự '\\n' literal ở cuối input/expectedOutput. "
             "supportQuote phải là ID EVIDENCE của đoạn kiến thức hỗ trợ. "
             "Đảm bảo các bài toán không trùng lặp ý tưởng."),
            ("human", f"Tạo đúng {size} bài viết mã khác nhau. Ngôn ngữ lập trình: {request.language}. "
             f"Ngôn ngữ đề bài & giải thích: {'English' if lang == 'en' else 'Tiếng Việt'}. "
             f"Mức độ: {request.difficulty}. Yêu cầu: {request.instruction or 'luyện kiến thức trọng tâm'}. "
             f"Không lặp hoặc diễn đạt lại các bài đã giữ/bị loại: {existing or 'không có'}. "
             "Mọi câu phải trực tiếp đáp ứng đúng yêu cầu, không chỉ nhắc tên chủ đề. "
             "Trường explanation phải giải thích thuật toán và các bước giải cụ thể, không nhắc lại đề bài.\n"
             f"Các đoạn kiến thức:\n{source_message}"),
        ]
        async with model_slots:
            with measure_stage("programming.generate", size):
                response = await structured.ainvoke(messages)
        parsed = parse_candidates(response, evidence)
        reviewed, issues = review_programming_questions(parsed, source, request)
        if reviewed:
            with measure_stage("programming.verify", len(reviewed)):
                verified_indices = await verify_instruction_fulfillment(
                    model, request.instruction, reviewed, evidence=source_message,
                )
            rejected_stems.extend(
                question.stem for idx, question in enumerate(reviewed) if idx not in verified_indices
            )
            reviewed = [question for idx, question in enumerate(reviewed) if idx in verified_indices]
        return [add_standard_imports(question) for question in reviewed[:size]]

    for attempt in range(3):
        accepted, issues = review_programming_questions(candidates, source, request)
        missing = request.count - len(accepted)
        if missing <= 0:
            break
        if attempt:
            logger.warning("Programming practice candidates insufficient requested=%s received=%s valid=%s issues=%s",
                           request.count, len(candidates), len(accepted), dict(issues))
        batch_sizes = [min(5, missing - start) for start in range(0, missing, 5)]
        candidate_sizes = [min(5, max(size + 1, size * 2)) for size in batch_sizes]
        batches = await asyncio.gather(*(
            generate_batch(size, index + attempt, accepted) for index, size in enumerate(candidate_sizes)
        ))
        candidates.extend(question for batch in batches for question in batch)

    accepted, issues = review_programming_questions(candidates, source, request)
    if len(accepted) < request.count:
        logger.warning("Programming practice candidates insufficient requested=%s received=%s valid=%s issues=%s",
                       request.count, len(candidates), len(accepted), dict(issues))
        if not accepted:
            raise ValueError(next(iter(issues), "Programming practice question count mismatch"))
        logger.info("Programming practice returning partial batch requested=%s returned=%s",
                    request.count, len(accepted))
    return ProgrammingPracticeDraft(questions=[question.model_copy(update={
        "sourceLocation": (source_location(full_source, question.supportQuote, request.material.mimeType)
                           if normalize(question.supportQuote) in normalize(full_source) else None),
        "sourceUrls": web_urls if web_text and normalize(question.supportQuote) in normalize(web_text) else [],
    }) for question in accepted[:request.count]])
