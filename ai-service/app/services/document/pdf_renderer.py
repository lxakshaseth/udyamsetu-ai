"""Bounded single-page PDF rendering; invoke in an isolated worker."""

from io import BytesIO

import pypdfium2 as pdfium  # type: ignore[import-untyped]

from app.core.exceptions import AppError


def render_page(
    data: bytes, page_index: int, dpi: int = 150, max_pixels: int = 25_000_000
) -> bytes:
    if not data.startswith(b"%PDF-") or len(data) > 10_485_760 or not 72 <= dpi <= 200:
        raise AppError(422, "DOCUMENT_CORRUPTED", "Document could not be rendered.")
    document = None
    page = None
    bitmap = None
    try:
        document = pdfium.PdfDocument(data)
        if len(document) > 20 or page_index < 0 or page_index >= len(document):
            raise AppError(413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits.")
        page = document[page_index]
        width, height = page.get_size()
        scale = dpi / 72
        if width <= 0 or height <= 0 or (width * scale + 1) * (height * scale + 1) > max_pixels:
            raise AppError(413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits.")
        bitmap = page.render(scale=scale)
        output = BytesIO()
        bitmap.to_pil().save(output, format="PNG")
        result = output.getvalue()
        if len(result) > 10_485_760:
            raise AppError(413, "DOCUMENT_RESOURCE_LIMIT_EXCEEDED", "Document exceeds limits.")
        return result
    except AppError:
        raise
    except Exception:
        raise AppError(422, "DOCUMENT_CORRUPTED", "Document could not be rendered.") from None
    finally:
        if bitmap is not None:
            bitmap.close()
        if page is not None:
            page.close()
        if document is not None:
            document.close()
