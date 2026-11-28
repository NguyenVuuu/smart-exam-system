import re
import unicodedata
from typing import Literal

_VIETNAMESE_DIACRITIC_RE = re.compile(
    r"[àáâãăạảấầẩẫậắằẳẵặèéêẹẻẽếềểễệìíịỉĩòóôõơọỏốồổỗộớờởỡợùúûũưụủứừửữựỳýỵỷỹđ]",
    re.IGNORECASE,
)
_EXPLICIT_ENGLISH_RE = re.compile(
    r"\b(?:bằng\s+tiếng\s+anh|tiếng\s+anh|in\s+english|english\s+only|use\s+english|write\s+in\s+english|answer\s+in\s+english)\b",
    re.IGNORECASE,
)
_EXPLICIT_VIETNAMESE_RE = re.compile(
    r"\b(?:bằng\s+tiếng\s+việt|tiếng\s+việt|in\s+vietnamese|dịch\s+sang\s+tiếng\s+việt)\b",
    re.IGNORECASE,
)
_UNACCENTED_VIETNAMESE_WORDS = {
    "bai", "bang", "ban", "bao", "cac", "cau", "chi", "cho", "chuong", "co", "cua",
    "de", "dem", "duoc", "giai", "giup", "hay", "hoi", "khong", "kiem", "la", "lap",
    "luyen", "mang", "minh", "mot", "muc", "nay", "nhung", "on", "phan", "sau", "sinh",
    "tap", "tao", "the", "thich", "tieng", "tinh", "toi", "tra", "trinh", "trong", "tu",
    "va", "ve", "viet", "voi", "vong",
}


_SINGLE_WORD_ENGLISH = {"hello", "hi", "hey", "thanks", "bye", "ok", "okay", "yes", "no"}

def detect_requested_language(text: str | None) -> Literal["en", "vi"]:
    """Infer whether the user requested English output or defaults to Vietnamese."""
    if not text or not text.strip():
        return "vi"
    if _EXPLICIT_ENGLISH_RE.search(text):
        return "en"
    if _EXPLICIT_VIETNAMESE_RE.search(text):
        return "vi"
    if _VIETNAMESE_DIACRITIC_RE.search(text):
        return "vi"
    words = re.findall(r"[a-z]+", unicodedata.normalize("NFKC", text).casefold())
    if len(words) == 1:
        return "en" if words[0] in _SINGLE_WORD_ENGLISH else "vi"
    if len(words) < 2:
        return "vi"
    if any(word in _UNACCENTED_VIETNAMESE_WORDS for word in words):
        return "vi"
    return "en"
