# Module status

| Module | Status | Evidence and remaining work |
| --- | --- | --- |
| AI-01 foundation | PARTIALLY_VERIFIED | Local health/lifecycle tests; deployment controls and environment remain unverified. |
| AI-02 contracts/auth | PARTIALLY_VERIFIED | Opt-in bearer routes and contract tests; several operations are unavailable. |
| AI-03 providers | PARTIALLY_VERIFIED | Groq, Gemini, OpenAI and Ollama adapters have mock tests; no live model verification or connected business generation. |
| AI-04 ASR | INCOMPLETE | Local experimental path; no available FFprobe or actual model/quality test. |
| AI-05 OCR | INCOMPLETE | Synthetic PDF components; document endpoint disabled, real OCR unavailable. |
| AI-06 facts | INCOMPLETE | Four narrow deterministic fields; financial extraction and context are missing. |
| AI-07 conversation | INCOMPLETE | Opt-in training text workflow and synthetic database tests; broad multilingual conversation and financial workflows remain. |
| AI-08 retrieval | INCOMPLETE | Opt-in lexical ranking for caller-supplied passages; no embeddings, scheme retrieval or eligibility filtering. |
| AI-09 grounding | INCOMPLETE | Opt-in verbatim excerpt with caller-supplied reference; no independent source or claim verification. |
| AI-10 TTS | INCOMPLETE | Isolated mock-tested Azure adapter; no enabled audio delivery or actual synthesis. |
| AI-11 evaluation | INCOMPLETE | Protected metrics and precomputed OCR fixture scoring; most evaluators, real model quality and live costs absent. |
| AI-12 deployment | BLOCKED_BY_CONFIGURATION | Dockerfile exists but Docker engine is unavailable; no tested image or production environment. |

See [AI evaluation](../AI_EVALUATION.md), [progress](../../AI_SERVICE_PROGRESS.md) and [integration report](../FINAL_AI_SERVICE_REPORT.md) for component-specific paths and historical test details.
