from soes_agent.language import detect_requested_language


def test_detect_requested_language_defaults_to_vietnamese():
    assert detect_requested_language(None) == "vi"
    assert detect_requested_language("") == "vi"
    assert detect_requested_language("Ôn tập vòng lặp và mảng trong Java") == "vi"
    assert detect_requested_language("vong lap va mang") == "vi"


def test_detect_requested_language_switches_to_english_for_english_or_explicit_request():
    assert detect_requested_language("hello") == "en"
    assert detect_requested_language("hi") == "en"
    assert detect_requested_language("sinh câu hỏi bằng tiếng anh về OOP") == "en"
    assert detect_requested_language("Generate Java questions in English") == "en"
    assert detect_requested_language("Arrays and loops practice") == "en"
    assert detect_requested_language("Bóc tách bằng tiếng việt") == "vi"
