from fastapi.testclient import TestClient
import base64
import threading
from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import ValidationError
import pytest

from soes_agent import main
from soes_agent.contracts import QuestionDraftRequest
from soes_agent import question_generation
from soes_agent import materials
from soes_agent.question_generation import generate_question_draft


REQUEST = {
    "model": "gemini-3.5-flash-lite",
    "systemInstruction": "Chỉ dùng tài liệu.",
    "prompt": "Tạo một câu hỏi.",
    "contents": [{"type": "text", "text": "Nội dung môn học"}],
    "responseSchema": {"type": "object", "properties": {"questions": {"type": "array"}}},
    "timeoutSeconds": 60,
    "maxOutputTokens": 4096,
}


@pytest.mark.asyncio
async def test_rejected_questions_are_not_returned_after_final_repair(monkeypatch):
    calls = []

    class Model:
        def with_structured_output(self, _schema, *, method):
            return self

        async def ainvoke(self, _messages):
            calls.append(True)
            return {"questions": [{"title": "Invalid candidate"}]}

    async def reject(*_args, **_kwargs):
        return set()

    monkeypatch.setattr(question_generation, "verify_instruction_fulfillment", reject)
    with pytest.raises(ValueError, match="did not satisfy"):
        await generate_question_draft(Model(), QuestionDraftRequest.model_validate(REQUEST))
    assert len(calls) == 2


def test_question_endpoint_requires_service_secret(monkeypatch):
    monkeypatch.setenv("AI_AGENT_SHARED_SECRET", "test-secret")
    assert TestClient(main.app).post("/v1/teacher/question-draft", json=REQUEST).status_code == 401


def test_question_endpoint_uses_selected_model(monkeypatch):
    async def accept_instruction(_model, _instruction, items, **_kwargs):
        return set(range(len(items)))

    monkeypatch.setattr(question_generation, "verify_instruction_fulfillment", accept_instruction)
    class Model:
        def with_structured_output(self, _schema, *, method):
            assert method == "function_calling"
            return self

        async def ainvoke(self, _messages):
            return {"questions": [{"title": "Câu hỏi"}]}

    def selected_model(timeout_seconds, max_output_tokens, model_name):
        assert (timeout_seconds, max_output_tokens, model_name) == (60, 4096, REQUEST["model"])
        return Model()

    monkeypatch.setenv("AI_AGENT_SHARED_SECRET", "test-secret")
    monkeypatch.setattr(main, "get_model", selected_model)
    response = TestClient(main.app).post("/v1/teacher/question-draft", json=REQUEST,
        headers={"authorization": "Bearer test-secret"})
    assert response.status_code == 200
    assert response.json()["questions"][0]["title"] == "Câu hỏi"


def test_question_source_shape_and_timeout_are_bounded():
    with pytest.raises(ValidationError):
        QuestionDraftRequest.model_validate({**REQUEST, "contents": [{"type": "image", "text": "bad"}]})
    with pytest.raises(ValidationError):
        QuestionDraftRequest.model_validate({**REQUEST, "timeoutSeconds": 181})


@pytest.mark.asyncio
async def test_draft_uses_document_and_structured_output():
    class Model:
        def with_structured_output(self, schema, *, method):
            assert schema["parameters"] == REQUEST["responseSchema"]
            assert schema["name"] == "generate_questions"
            assert method == "function_calling"
            return self

        async def ainvoke(self, messages):
            assert isinstance(messages[0], SystemMessage)
            assert isinstance(messages[1], HumanMessage)
            assert messages[1].content[-1]["text"] == REQUEST["prompt"]
            return {"questions": [{"title": "Câu hỏi"}]}

    request = QuestionDraftRequest.model_validate({
        **REQUEST, "contents": [{"type": "document", "data": "YWJj", "mime_type": "application/pdf"}],
    })
    result = await generate_question_draft(Model(), request)
    assert result["questions"][0]["title"] == "Câu hỏi"


@pytest.mark.asyncio
async def test_teacher_generation_retrieves_from_text_and_pdf(monkeypatch):
    seen = []

    async def retrieve(text, query, *, title):
        seen.append((text, query, title))
        return "Đoạn tài liệu đã chọn"

    monkeypatch.setattr(question_generation, "retrieve_material", retrieve)
    monkeypatch.setattr(question_generation, "extract_source_bytes", lambda _raw, _mime: "Nội dung PDF")
    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "contents": [{"type": "text", "text": "Nội dung TXT"},
                     {"type": "document", "data": "YWJj", "mime_type": "application/pdf"}],
    })

    parts = await question_generation._source_parts(request)

    assert "Nội dung TXT" in seen[0][0]
    assert "Nội dung PDF" in seen[0][0]
    assert parts == [{"type": "text", "text": "Đoạn tài liệu đã chọn"}]


@pytest.mark.asyncio
async def test_teacher_pdf_extraction_is_reused_for_same_authorized_content(monkeypatch):
    calls = 0

    def extract(_raw, _mime):
        nonlocal calls
        calls += 1
        return "Nội dung Java về vòng lặp for và mảng."

    monkeypatch.setattr(materials, "_extract_text", extract)
    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "contents": [{"type": "document", "data": base64.b64encode(b"teacher-cache-probe").decode(),
                      "mime_type": "application/pdf"}],
    })
    await question_generation._source_parts(request)
    await question_generation._source_parts(request)
    assert calls == 1


@pytest.mark.asyncio
async def test_teacher_multiple_pdfs_extract_concurrently_in_original_order(monkeypatch):
    started = threading.Barrier(2)

    def extract(raw, _mime):
        started.wait(timeout=2)
        return raw.decode()

    async def retrieve(text, _query, *, title):
        assert title == "Tài liệu môn học"
        return text

    monkeypatch.setattr(question_generation, "extract_source_bytes", extract)
    monkeypatch.setattr(question_generation, "retrieve_material", retrieve)
    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "contents": [
            {"type": "document", "data": base64.b64encode(value).decode(),
             "mime_type": "application/pdf"}
            for value in (b"first", b"second")
        ],
    })

    parts = await question_generation._source_parts(request)
    assert parts[0]["text"].index("first") < parts[0]["text"].index("second")


@pytest.mark.asyncio
async def test_exam_extraction_keeps_original_document(monkeypatch):
    async def unexpected(*_args, **_kwargs):
        raise AssertionError("Exam extraction must not use retrieval")

    monkeypatch.setattr(question_generation, "retrieve_material", unexpected)
    request = QuestionDraftRequest.model_validate({
        **REQUEST, "extraction": True,
        "contents": [{"type": "document", "data": "YWJj", "mime_type": "application/pdf"}],
    })

    assert await question_generation._source_parts(request) == [
        {"type": "media", "data": "YWJj", "mime_type": "application/pdf"}]
from soes_agent.question_generation import _retrieval_query


def test_short_teacher_prompt_retrieves_requested_topic():
    prompt = ("Môn học: Lập trình Java. Nguồn: giáo trình.\n"
              "Sinh 5 câu mới từ tài liệu.\n"
              "Yêu cầu bổ sung (không đổi số lượng): vòng lặp\n"
              "KIỂM TRA TRƯỚC KHI TRẢ: đúng dạng và độ khó.")
    assert _retrieval_query(prompt) == "vòng lặp"
    assert _retrieval_query("Môn học: Lập trình Java. Nguồn: giáo trình.") == ""


def _objective_schema(count: int) -> dict:
    return {
        "type": "object",
        "properties": {
            "questions": {
                "type": "array",
                "minItems": count,
                "maxItems": count,
                "items": {
                    "type": "object",
                    "required": ["title", "type", "difficulty", "difficultyReason", "explanation", "options"],
                    "properties": {
                        "title": {"type": "string"},
                        "type": {"type": "string", "enum": ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE"]},
                        "difficulty": {"type": "string", "enum": ["EASY"]},
                        "difficultyReason": {"type": "string"},
                        "explanation": {"type": "string"},
                        "sourceLocation": {"type": "string"},
                        "options": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "content": {"type": "string"},
                                    "isCorrect": {"type": "boolean"},
                                },
                            },
                        },
                    },
                },
            }
        },
    }


@pytest.mark.asyncio
async def test_teacher_objective_draft_populates_source_location_and_strips_quote(monkeypatch):
    from soes_agent import question_objective_grounding as grounding

    pdf_text = (
        "[Trang 1] Chương 1: Giới thiệu\n"
        "1.1 Lớp final trong Java\n"
        "Từ khóa final class dùng để khai báo lớp không thể có lớp con kế thừa từ nó.\n"
        "Mục đích của final class là ngăn chặn việc ghi đè và bảo toàn thiết kế lớp."
    )
    monkeypatch.setattr(question_generation, "extract_source_bytes", lambda _raw, _mime: pdf_text)

    async def fake_retrieve(text, _query, *, title):
        return text

    monkeypatch.setattr(question_generation, "retrieve_material", fake_retrieve)

    async def fake_verify_answers(_model, candidates, *_args):
        return set(range(len(candidates)))

    async def fake_verify_instruction(_model, _req, items, **_kwargs):
        return set(range(len(items)))

    monkeypatch.setattr(grounding, "verify_objective_answers", fake_verify_answers)
    monkeypatch.setattr(grounding, "verify_instruction_fulfillment", fake_verify_instruction)

    class Model:
        def with_structured_output(self, _schema, *, method):
            return self

        async def ainvoke(self, _messages):
            return {
                "questions": [
                    {
                        "title": "Ý nghĩa của từ khóa final class trong Java là gì?",
                        "type": "SINGLE_CHOICE",
                        "difficulty": "EASY",
                        "difficultyReason": "Nhận biết khái niệm.",
                        "explanation": "Lớp final không thể có lớp con kế thừa.",
                        "sourceLocation": "",
                        "supportQuote": "EVIDENCE_0001",
                        "options": [
                            {"content": "Không thể kế thừa từ lớp này", "isCorrect": True},
                            {"content": "Bắt buộc phải là abstract", "isCorrect": False},
                        ],
                    }
                ]
            }

    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "contents": [{"type": "document", "data": base64.b64encode(b"pdf").decode(), "mime_type": "application/pdf"}],
        "responseSchema": _objective_schema(1),
    })
    result = await generate_question_draft(Model(), request)
    q = result["questions"][0]
    assert "supportQuote" not in q
    assert "Trang 1" in q["sourceLocation"]


@pytest.mark.asyncio
async def test_teacher_objective_draft_batches_in_parallel_for_large_count(monkeypatch):
    from soes_agent import question_objective_grounding as grounding

    source = "\n".join(
        f"[Trang {i}] Khái niệm Java số {i} giúp lập trình viên tổ chức mã nguồn rõ ràng và an toàn hơn."
        for i in range(1, 15)
    )

    async def fake_retrieve(text, _query, *, title):
        return text

    monkeypatch.setattr(question_generation, "retrieve_material", fake_retrieve)

    async def fake_verify_answers(_model, candidates, *_args):
        return set(range(len(candidates)))

    async def fake_verify_instruction(_model, _req, items, **_kwargs):
        return set(range(len(items)))

    monkeypatch.setattr(grounding, "verify_objective_answers", fake_verify_answers)
    monkeypatch.setattr(grounding, "verify_instruction_fulfillment", fake_verify_instruction)

    batch_sizes = []
    counter = 0
    topics = [
        "Đóng gói dữ liệu bằng private field", "Kế thừa lớp cha qua extends",
        "Đa hình động khi ghi đè phương thức", "Lớp trừu tượng abstract class",
        "Giao diện interface đa kế thừa", "Biến và phương thức static",
        "Hàm khởi tạo constructor mặc định", "Nạp chồng overloading cùng tên khác tham số",
        "Ghi đè overriding cùng chữ ký", "Xử lý ngoại lệ try catch finally",
        "Đọc ghi luồng InputStream OutputStream", "Danh sách động ArrayList truy cập chỉ số",
        "Bảng băm HashMap lưu cặp khóa giá trị", "Đa luồng Thread và Runnable",
        "Biểu thức Lambda và Stream API",
    ]

    class Model:
        def with_structured_output(self, schema, *, method):
            batch_sizes.append(schema["parameters"]["properties"]["questions"]["maxItems"])
            return self

        async def ainvoke(self, _messages):
            nonlocal counter
            size = batch_sizes[-1]
            items = []
            for idx in range(size):
                topic = topics[counter % len(topics)]
                counter += 1
                items.append({
                    "title": f"{topic} có vai trò gì?",
                    "type": "SINGLE_CHOICE",
                    "difficulty": "EASY",
                    "difficultyReason": "Nhận biết.",
                    "explanation": "Giải thích chi tiết.",
                    "supportQuote": f"EVIDENCE_{(idx % 6) + 1:04d}",
                    "options": [
                        {"content": "Đáp án đúng", "isCorrect": True},
                        {"content": "Đáp án sai", "isCorrect": False},
                    ],
                })
            return {"questions": items}

    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "contents": [{"type": "text", "text": source}],
        "responseSchema": _objective_schema(10),
    })
    result = await generate_question_draft(Model(), request)
    assert len(batch_sizes) == 2
    assert len(result["questions"]) == 10


def _mixed_schema(count: int) -> dict:
    return {
        "type": "object",
        "required": ["questions"],
        "properties": {
            "questions": {
                "type": "array",
                "minItems": count,
                "maxItems": count,
                "items": {
                    "type": "object",
                    "required": ["title", "type", "difficulty"],
                    "properties": {
                        "title": {"type": "string"},
                        "type": {
                            "type": "string",
                            "enum": ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "PROGRAMMING"],
                        },
                        "difficulty": {"type": "string", "enum": ["EASY", "MEDIUM", "HARD"]},
                        "difficultyReason": {"type": "string"},
                        "explanation": {"type": "string"},
                        "options": {"type": "array"},
                        "starterCode": {"type": "string"},
                        "language": {"type": "string", "enum": ["JAVA", "C", "CPP"]},
                        "content": {"type": "string"},
                        "testCases": {"type": "array"},
                    },
                },
            }
        },
    }


@pytest.mark.asyncio
async def test_resolve_mixed_split_regex_and_llm_planner():
    from soes_agent import question_mixed_generation as mixed

    class UnusedModel:
        def with_structured_output(self, *_args, **_kwargs):
            raise AssertionError("LLM planner should not be called when regex matches")

    obj, prog = await mixed.resolve_mixed_split(UnusedModel(), 10, "Tạo 7 trắc nghiệm và 3 lập trình")
    assert (obj, prog) == (7, 3)

    class PlannerModel:
        def with_structured_output(self, schema, *, method):
            assert method == "json_schema"
            return self

        async def ainvoke(self, _messages):
            return {"objectiveCount": 6, "programmingCount": 4}

    obj2, prog2 = await mixed.resolve_mixed_split(PlannerModel(), 10, "ưu tiên bài tập code vừa phải")
    assert (obj2, prog2) == (6, 4)


@pytest.mark.asyncio
async def test_teacher_mixed_draft_grounds_objective_and_fills_fallback(monkeypatch):
    from soes_agent import question_mixed_generation as mixed
    from soes_agent import question_objective_grounding as grounding

    source = "\n".join([
        "[Trang 12] Chương 3: Lập trình hướng đối tượng",
        "3.1 Đóng gói dữ liệu",
        "Đóng gói trong Java giúp ẩn dữ liệu nội bộ qua từ khóa private và getter/setter.",
        "[Trang 13] 3.2 Kế thừa",
        "Kế thừa cho phép lớp con dùng lại thuộc tính và phương thức của lớp cha qua extends.",
    ])
    monkeypatch.setattr(question_generation, "extract_source_bytes", lambda _raw, _mime: source)

    async def fake_retrieve(text, _query, *, title):
        return text

    monkeypatch.setattr(question_generation, "retrieve_material", fake_retrieve)

    async def fake_verify_answers(_model, candidates, *_args):
        return set(range(len(candidates)))

    async def fake_verify_instruction(_model, _req, items, **_kwargs):
        return set(range(len(items)))

    monkeypatch.setattr(grounding, "verify_objective_answers", fake_verify_answers)
    monkeypatch.setattr(grounding, "verify_instruction_fulfillment", fake_verify_instruction)
    monkeypatch.setattr(mixed, "verify_instruction_fulfillment", fake_verify_instruction)

    class MixedModel:
        def __init__(self):
            self.calls = []

        def with_structured_output(self, schema, *, method):
            self.schema = schema
            return self

        async def ainvoke(self, _messages):
            props = self.schema["parameters"]["properties"]["questions"]["items"]["properties"]
            if "supportQuote" in props:
                # Return only 1 grounded objective question so fallback fill is also exercised for remaining 1
                return {
                    "questions": [
                        {
                            "title": "Từ khóa nào dùng để ẩn dữ liệu trong đóng gói Java?",
                            "type": "SINGLE_CHOICE",
                            "difficulty": "EASY",
                            "difficultyReason": "Nhận biết từ khóa đóng gói.",
                            "explanation": "private giúp ẩn dữ liệu nội bộ.",
                            "supportQuote": "EVIDENCE_0001",
                            "options": [
                                {"content": "private", "isCorrect": True},
                                {"content": "public", "isCorrect": False},
                            ],
                        }
                    ]
                }
            if "testCases" in props:
                return {
                    "questions": [
                        {
                            "title": "Viết hàm cộng hai số nguyên",
                            "type": "PROGRAMMING",
                            "difficulty": "MEDIUM",
                            "difficultyReason": "Vận dụng hàm cơ bản.",
                            "explanation": "Đọc hai số từ standard input và in ra tổng của chúng.",
                            "language": "JAVA",
                            "content": "Viết chương trình Java đọc hai số nguyên a và b từ bàn phím rồi in ra tổng a + b trên một dòng.",
                            "starterCode": "int sum(int a, int b) { return 0; }",
                            "testCases": [
                                {"input": "2 3", "expectedOutput": "5", "isHidden": False},
                                {"input": "0 0", "expectedOutput": "0", "isHidden": True},
                                {"input": "-4 9", "expectedOutput": "5", "isHidden": True},
                            ],
                        }
                    ]
                }
            # Fallback objective fill
            return {
                "questions": [
                    {
                        "title": "Từ khóa nào dùng để kế thừa lớp trong Java?",
                        "type": "SINGLE_CHOICE",
                        "difficulty": "EASY",
                        "difficultyReason": "Nhận biết cú pháp kế thừa.",
                        "explanation": "extends dùng cho kế thừa lớp.",
                        "options": [
                            {"content": "extends", "isCorrect": True},
                            {"content": "implements", "isCorrect": False},
                        ],
                    }
                ]
            }

    request = QuestionDraftRequest.model_validate({
        **REQUEST,
        "prompt": "Yêu cầu từ giảng viên: tạo 2 trắc nghiệm và 1 lập trình",
        "contents": [{"type": "document", "data": base64.b64encode(b"pdf").decode(), "mime_type": "application/pdf"}],
        "responseSchema": _mixed_schema(3),
    })
    result = await generate_question_draft(MixedModel(), request)
    questions = result["questions"]
    assert len(questions) == 3
    obj_qs = [q for q in questions if q["type"] != "PROGRAMMING"]
    prog_qs = [q for q in questions if q["type"] == "PROGRAMMING"]
    assert len(obj_qs) == 2
    assert len(prog_qs) == 1
    assert any("Trang 12" in (q.get("sourceLocation") or "") for q in obj_qs)
    assert all("supportQuote" not in q for q in obj_qs)


def test_prioritize_passages_prefers_central_topic_over_passing_mention():
    from soes_agent.question_objective_grounding import _prioritize_passages

    passing_setter = "Phương thức setter dùng để cập nhật giá trị cho đối tượng hoặc phần tử trong mảng."
    central_array_loop = (
        "Mảng một chiều lưu trữ tập hợp phần tử cùng kiểu, thường được duyệt bằng vòng lặp for hoặc vòng lặp while. "
        "Chỉ số mảng bắt đầu từ 0 nên vòng lặp cần dừng trước độ dài mảng."
    )
    ranked, match_count = _prioritize_passages(
        [passing_setter, central_array_loop],
        "sinh cho tôi 15 câu trắc nghiệm và 5 câu lập trình nội dung về mảng và vòng lặp",
        15,
    )
    assert match_count == 2
    assert ranked[0] == central_array_loop
