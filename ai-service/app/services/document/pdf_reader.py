"""Native text extraction; callers must isolate this parser before exposing it to uploads."""

from dataclasses import dataclass, field
from io import BytesIO

from pypdf import PdfReader

from app.core.exceptions import AppError


@dataclass(frozen=True)
class TextPage:
    page_number: int
    text: str = field(repr=False)


def read_pdf(
    data: bytes,
    max_bytes: int = 10_485_760,
    max_pages: int = 20,
    max_page_chars: int = 100_000,
    max_total_chars: int = 180_000,
) -> list[TextPage]:
    if not data:
        raise AppError(422, "DOCUMENT_EMPTY", "Document is empty.")
    if len(data) > max_bytes:
        raise AppError(413, "DOCUMENT_TOO_LARGE", "Document exceeds size limit.")
    if not data.startswith(b"%PDF-"):
        raise AppError(415, "DOCUMENT_FORMAT_UNSUPPORTED", "Document format mismatch.")
    try:
        reader = PdfReader(BytesIO(data), strict=True)
        if reader.is_encrypted:
            raise AppError(422, "DOCUMENT_ENCRYPTED", "An unlocked document is required.")
        count = len(reader.pages)
        if count == 0:
            raise AppError(422, "DOCUMENT_EMPTY", "Document is empty.")
        if count > max_pages:
            raise AppError(413, "DOCUMENT_TOO_MANY_PAGES", "Document exceeds page limit.")
        result = []
        total = 0
        for number, page in enumerate(reader.pages, 1):
            text = page.extract_text() or ""
            total += len(text)
            if len(text) > max_page_chars or total > max_total_chars:
                raise AppError(413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits.")
            result.append(TextPage(number, text))
        return result
    except AppError:
        raise
    except Exception:
        raise AppError(422, "DOCUMENT_CORRUPTED", "Document could not be read.") from None
