# Document intelligence: partial implementation

`POST /internal/document` remains disabled. This phase adds a local processing pipeline, not an end-to-end document service. The backend's document workflow and the AI service's shared request and response schemas were inspected; the backend has a disabled document provider and no working document AI client path. The schema allows only the existing five candidate field names. No raw document or extracted text is sent to an external model.

Implemented components:

- `document_validator` checks size, decoded image dimensions, declared versus actual JPEG/PNG/WebP type, image integrity, and single-frame input.
- `pdf_reader` extracts native text and `pdf_renderer` renders individual pages with pixel limits. Short-lived parsing workers have wall-clock limits and POSIX CPU/address-space limits; Windows has no equivalent enforced memory limit here.
- `document_classifier` uses conservative keyword combinations and returns UNKNOWN for ties or weak signals.
- `evidence_mapper` extracts a small set of explicitly labelled allowed fields, retaining the exact page quote. These are candidates, never authoritative business facts.
- `pii_masking` is a best-effort utility for common PAN, Aadhaar and labelled account patterns; it is not a complete privacy filter and cannot make arbitrary document text safe to expose.
- `tesseract_provider` runs a locally installed Tesseract executable with a timeout and bounded text output. Only eng, hin and mar language codes are accepted. It does not validate that language packs are installed.

Tesseract and its language packs were not found on this machine, and no real OCR was run. The local pipeline renders pages with little native text and attempts OCR; failures become manual-review warnings. Pages containing both substantial native text and scanned content can be missed. No document endpoint invokes these components. Private-reference integration, privacy-filtered response pages, model fallback, document-specific extractors, and metrics remain unfinished. Windows workers have no OS-enforced memory limits, and OCR does not yet run in a restricted network/filesystem sandbox. PII masking is heuristic and must not be relied upon for identity documents. Do not use these components on production or sensitive uploads until these gaps and privacy requirements are reviewed.

Local Python dependencies, including pypdfium2 for rendering, are declared in the optional `document-local` extra. Install with `python -m pip install -e '.[document-local]'`. Tesseract and the required `eng`, `hin`, and `mar` language data are external system dependencies. For Windows, install Tesseract through your organization's approved package source and add its executable to PATH. For Linux, install the distribution's Tesseract package and the corresponding language-data packages. No binaries or language data are installed by the Python extra.

The synthetic tests create PDFs and images in memory; they do not include real identity or business documents. An evaluation dataset has not been provided. Collect synthetic or explicitly consented examples, with reference text and field evidence, before measuring OCR accuracy. Do not report mocked tests as OCR accuracy. `scripts/evaluate_document_ai.py` evaluates existing predictions only: each JSONL row supplies `reference_text_path`, `prediction_text_path`, `category`, `predicted_category`, and `latency_ms`. Paths are relative to the manifest. It reports WER, CER, classification accuracy and latency; unimplemented metrics are explicitly listed. Example:

```powershell
.\.venv\Scripts\python.exe scripts/evaluate_document_ai.py manifest.jsonl --json-output report.json --csv-output categories.csv
```

PowerShell checks from `ai-service`:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m mypy app
```
