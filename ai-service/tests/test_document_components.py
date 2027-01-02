from io import BytesIO

import pytest
from PIL import Image
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app.core.exceptions import AppError
from app.services.document.document_classifier import classify
from app.services.document.document_validator import validate_image
from app.services.document.evidence_mapper import extract_candidates
from app.services.document.pdf_reader import TextPage, read_pdf
from app.services.document.pii_masking import mask_pii


def synthetic_pdf(text="Business name: Example Shop"):
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    ref = writer._add_object(font)
    page[NameObject("/Resources")] = DictionaryObject(
        {NameObject("/Font"): DictionaryObject({NameObject("/F1"): ref})}
    )
    content = DecodedStreamObject()
    content.set_data(f"BT /F1 12 Tf 72 700 Td ({text}) Tj ET".encode("ascii"))
    page[NameObject("/Contents")] = writer._add_object(content)
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


def test_pdf_native_extraction_with_provenance():
    pages = read_pdf(synthetic_pdf())
    assert pages[0].text.strip() == "Business name: Example Shop"
    candidates = extract_candidates(pages, ["business_name"])
    assert len(candidates) == 1 and candidates[0].value == "Example Shop"
    assert candidates[0].source_quote in pages[0].text
    assert extract_candidates(pages, ["active_sites"]) == []


def test_pdf_rejects_encrypted_corrupt_and_page_limits():
    writer = PdfWriter()
    writer.add_blank_page(width=100, height=100)
    writer.encrypt("synthetic-password")
    output = BytesIO()
    writer.write(output)
    with pytest.raises(AppError) as error:
        read_pdf(output.getvalue())
    assert error.value.code == "DOCUMENT_ENCRYPTED"
    with pytest.raises(AppError):
        read_pdf(b"%PDF-corrupted")
    with pytest.raises(AppError):
        read_pdf(synthetic_pdf(), max_pages=0)


def test_image_validation_and_mime_mismatch():
    output = BytesIO()
    Image.new("RGB", (20, 10), color="white").save(output, format="PNG")
    data = output.getvalue()
    assert validate_image(data, "image/png").width == 20
    with pytest.raises(AppError) as error:
        validate_image(data, "image/jpeg")
    assert error.value.code == "DOCUMENT_FORMAT_UNSUPPORTED"
    with pytest.raises(AppError):
        validate_image(data, "image/png", max_pixels=100)
    with pytest.raises(AppError):
        validate_image(data[:20], "image/png")


def test_classification_unknown_on_ambiguous_signals():
    assert classify("Udyam Registration\nEnterprise Name: Example") == "UDYAM_CERTIFICATE"
    assert classify("some unrelated content") == "UNKNOWN"
    assert classify("Udyam Registration enterprise name GSTIN goods and services tax") == "UNKNOWN"


def test_sensitive_identifiers_are_masked():
    masked = mask_pii("PAN ABCDE1234F Aadhaar 1234 5678 9012 account number: 12345678901")
    assert "ABCDE1234F" not in masked and "1234 5678 9012" not in masked
    assert "12345678901" not in masked


@pytest.mark.asyncio
async def test_missing_ocr_binary_returns_sanitized_error(monkeypatch):
    from app.services.document.tesseract_provider import extract_text

    monkeypatch.setattr("app.services.document.tesseract_provider.shutil.which", lambda _: None)
    with pytest.raises(AppError) as error:
        await extract_text(b"synthetic", ["eng"])
    assert error.value.code == "OCR_PROVIDER_UNAVAILABLE"


@pytest.mark.asyncio
async def test_ocr_adapter_uses_bounded_subprocess_output(monkeypatch):
    import asyncio
    import sys

    from app.services.document.tesseract_provider import extract_text

    original = asyncio.create_subprocess_exec

    async def mock_process(*args, **kwargs):
        assert args[1:4] == ("stdin", "stdout", "-l")
        return await original(
            sys.executable,
            "-c",
            "import sys; sys.stdin.buffer.read(); print('Synthetic text')",
            **kwargs,
        )

    monkeypatch.setattr(
        "app.services.document.tesseract_provider.shutil.which", lambda _: "synthetic"
    )
    monkeypatch.setattr(
        "app.services.document.tesseract_provider.asyncio.create_subprocess_exec", mock_process
    )
    assert (await extract_text(b"not a real image", ["eng"])).strip() == "Synthetic text"


def test_evidence_never_infers_unlabelled_values():
    pages = [TextPage(1, "Employees: 42\nBusiness name: Sample Firm\nEmployee count: 4")]
    candidates = extract_candidates(pages, ["business_name", "employee_count"])
    assert [item.value for item in candidates] == ["Sample Firm", 4]
    assert all(item.source_quote in pages[0].text for item in candidates)


def test_real_pdf_render_uses_pixel_limit():
    from app.services.document.pdf_renderer import render_page

    pdf = synthetic_pdf()
    image = render_page(pdf, 0, dpi=72)
    assert validate_image(image, "image/png").width == 612
    with pytest.raises(AppError) as error:
        render_page(pdf, 0, dpi=72, max_pixels=100)
    assert error.value.code == "DOCUMENT_RESOURCE_LIMIT_EXCEEDED"


@pytest.mark.asyncio
async def test_isolated_pdf_parsing_rendering_and_timeout():
    import base64

    from app.services.document.isolated_runner import run_worker

    data = synthetic_pdf()
    pages = await run_worker("pdf_text", data)
    assert pages[0]["text"].strip() == "Business name: Example Shop"
    encoded = await run_worker("pdf_render", data)
    assert validate_image(base64.b64decode(encoded), "image/png").width > 600
    with pytest.raises(AppError) as error:
        await run_worker("pdf_text", data, timeout_seconds=0.00001)
    assert error.value.code == "DOCUMENT_PROCESSING_TIMEOUT"


@pytest.mark.asyncio
async def test_document_pipeline_native_pdf_and_missing_ocr(monkeypatch):
    from app.services.document.document_service import process_document

    native = await process_document(synthetic_pdf(), "application/pdf", ["eng"], ["business_name"])
    assert native.pages[0].method == "NATIVE_TEXT"
    assert native.candidates[0].value == "Example Shop"
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    output = BytesIO()
    writer.write(output)
    monkeypatch.setattr("app.services.document.tesseract_provider.shutil.which", lambda _: None)
    scanned = await process_document(output.getvalue(), "application/pdf", ["eng"], [])
    assert scanned.pages[0].method == "MANUAL"
    assert scanned.warnings == ("PAGE_REQUIRES_MANUAL_REVIEW",)


def test_document_offline_evaluation_reports_actual_values(tmp_path):
    from scripts.evaluate_document_ai import evaluate

    (tmp_path / "reference.txt").write_text("total 100", encoding="utf-8")
    (tmp_path / "prediction.txt").write_text("total 200", encoding="utf-8")
    result = evaluate(
        [
            {
                "reference_text_path": "reference.txt",
                "prediction_text_path": "prediction.txt",
                "category": "BUSINESS_INVOICE",
                "predicted_category": "BUSINESS_INVOICE",
                "latency_ms": 20,
            }
        ],
        tmp_path,
    )
    assert result["wer"] == 0.5
    assert result["classification_accuracy"] == 1
    assert "field_accuracy" in result["unavailable_metrics"]
