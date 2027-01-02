# AI evaluation: implemented subset

## Capability inventory

AI-01 is a service foundation; AI-02 authentication and contracts are partial; AI-03 LLM adapters and orchestration are partial and not connected to business operations. AI-04 ASR and AI-05 OCR have partial local implementations; AI-06 fact extraction is a narrow deterministic subset; AI-07 has an opt-in training text workflow. AI-08 and AI-09 have experimental caller-supplied lexical ranking and extractive responses, but no full retrieval or claim verification. AI-10 has an isolated Azure TTS adapter with no enabled audio endpoint. These statuses do not measure quality.

The offline runner currently evaluates **precomputed OCR text and classification predictions only**, reusing `scripts/evaluate_document_ai.py`. It never loads a model, calls a provider or contacts a database. ASR, NLP, conversation, retrieval, ranking, grounding, citations, TTS and end-to-end evaluators are not implemented and are reported `NOT_EVALUATED`. Missing datasets produce no scores.

Manifests are JSON objects validated by `evaluation.models.Dataset`: dataset ID and version, OCR module, synthetic or consented origin, permission description, explicit consent flag, prediction mode, optional model/version metadata, sample count, and samples with unique IDs, reference/prediction text paths and document categories. Latency is optional. Paths must be relative to the manifest, resolve inside its directory, and meet file and aggregate size limits. Consented data requires `--allow-consented`; this flag and metadata are operator attestations, not proof of consent or PII removal. Use non-identifying dataset IDs and never commit private records. No source text is exported by the runner.

WER and CER use edit distance divided by the number of reference words or characters, after whitespace normalization only. Classification accuracy is correct categories divided by samples. Both case and numeric values are retained. Zero reference denominators produce null, not zero. Latency metrics are null if no measured values are supplied. No confidence intervals, thresholds or critical-field metrics are currently computed. The report has separate reference-dataset and prediction checksums: changing predictions must not change dataset identity. Model and prompt metadata are supplied by the operator and are not independently verified.

The included `evaluation/datasets/ocr-smoke` is **two synthetic mock examples** for checking the evaluator, not a real OCR quality study. Its report is `evaluation/reports/ocr-smoke.json` with CSV, Markdown and HTML renderings alongside it. No real-model, provider, production-traffic or human-quality dataset has been evaluated.

PowerShell from `ai-service`:

```powershell
# No dataset: all modules report NOT_EVALUATED and the command exits 2.
.\.venv\Scripts\python.exe scripts/run_evaluation.py --module all --mode mock
# Explicit mock fixture; no provider calls.
.\.venv\Scripts\python.exe scripts/run_evaluation.py --module ocr --mode mock --manifest evaluation/datasets/ocr-smoke/manifest.json --output evaluation/reports/ocr-smoke.json
.\.venv\Scripts\python.exe scripts/generate_evaluation_report.py --input evaluation/reports/ocr-smoke.json --csv evaluation/reports/ocr-smoke.csv --markdown evaluation/reports/ocr-smoke.md --html evaluation/reports/ocr-smoke.html
```

`offline-real`, `authorized-remote`, and `human` modes label supplied precomputed predictions; they do not run or validate a model, and require matching manifest metadata. The current runner does not implement distributed evaluation, label-quality review, performance benchmarking or the requested full scorecard.
