import re


def validate_text(text: str, limit: int) -> str:
    """Validate without modifying the original text or source quotation."""
    if limit < 1 or not text.strip() or len(text) > limit:
        raise ValueError("Invalid text")
    return text


def normalize_whitespace(text: str) -> str:
    """Return an optional derived form; never replace the original text."""
    return re.sub(r"\s+", " ", text).strip()
