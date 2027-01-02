"""Private local document pipeline; not exposed as an HTTP operation."""

import asyncio
import base64
from dataclasses import dataclass, field

from app.core.exceptions import AppError
from app.schemas.contracts import DocumentCandidate, DocumentField, DocumentPage
from app.services.document.document_classifier import classify
from app.services.document.evidence_mapper import extract_candidates
from app.services.document.isolated_runner import run_worker
from app.services.document.pdf_reader import TextPage
from app.services.document.tesseract_provider import extract_text


@dataclass(frozen=True)
class DocumentResult:
    pages: tuple[DocumentPage, ...] = field(repr=False)
    candidates: tuple[DocumentCandidate, ...] = field(repr=False)
    category: str
    method: str
    warnings: tuple[str, ...]


async def process_document(
    data: bytes,
    mime: str,
    languages: list[str],
    allowed_fields: list[DocumentField],
    *,
    timeout_seconds: float = 90,
) -> DocumentResult:
    try:
        async with asyncio.timeout(timeout_seconds):
            return await _process(data, mime, languages, allowed_fields)
    except TimeoutError:
        raise AppError(
            504, "DOCUMENT_PROCESSING_TIMEOUT", "Document processing timed out."
        ) from None


async def _process(
    data: bytes, mime: str, languages: list[str], allowed_fields: list[DocumentField]
) -> DocumentResult:
    if mime == "application/pdf":
        values = await run_worker("pdf_text", data)
        raw_pages = [TextPage(page["page_number"], page["text"]) for page in values]
    else:
        await run_worker("image_validate", data, mime=mime)
        raw_pages = [TextPage(1, "")]
    pages: list[DocumentPage] = []
    warnings: list[str] = []
    for page in raw_pages:
        if len(page.text.strip()) >= 20:
            pages.append(
                DocumentPage(page_number=page.page_number, text=page.text, method="NATIVE_TEXT")
            )
            continue
        try:
            if mime == "application/pdf":
                rendered = await run_worker("pdf_render", data, page_index=page.page_number - 1)
                image = base64.b64decode(rendered, validate=True)
            else:
                image = data
            text = await extract_text(image, languages)
            pages.append(DocumentPage(page_number=page.page_number, text=text, method="OCR"))
        except AppError as exc:
            if exc.code in {"DOCUMENT_PROCESSING_TIMEOUT", "DOCUMENT_RESOURCE_LIMIT_EXCEEDED"}:
                raise
            warnings.append("PAGE_REQUIRES_MANUAL_REVIEW")
            pages.append(
                DocumentPage(page_number=page.page_number, text=page.text, method="MANUAL")
            )
    text_pages = [TextPage(page.page_number, page.text) for page in pages]
    methods = {page.method for page in pages}
    method = next(iter(methods)) if len(methods) == 1 else "HYBRID"
    return DocumentResult(
        tuple(pages),
        tuple(extract_candidates(text_pages, allowed_fields)),
        classify("\n".join(page.text for page in pages)),
        method,
        tuple(warnings),
    )
