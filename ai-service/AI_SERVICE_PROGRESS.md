# AI service progress

## AI-01: foundation in progress

Implemented application factory, service-relative Pydantic settings, request/correlation IDs, sanitized request logging and error handling, security headers, bounded declared/consumed request bodies, health endpoints, all-false capabilities, temporary-directory lifecycle, and shared HTTPX lifecycle. No AI inference or outbound provider call is implemented. See `docs/ARCHITECTURE.md` and `docs/BACKEND_COMPATIBILITY.md` for security boundaries and the facts-route discrepancy.

## Future phases

| Phase | Status |
| --- | --- |
| AI-02 service authentication and contracts | PARTIAL — contract layer only; no inference or production verification |
| AI-03 provider integration | PARTIAL — adapters and internal orchestration; not connected to business endpoints or live verified |
| AI-04 speech recognition | PARTIAL — experimental local-only endpoint; no real transcription verified |
| AI-05 OCR and document extraction | PARTIAL — local components; endpoint remains disabled |
| AI-06 structured fact extraction | PARTIAL — opt-in deterministic subset; no LLM or evaluation |
| AI-07 conversation intelligence | PARTIAL — opt-in training text worker, recommendations and confirmation; broader conversational capabilities pending |
| AI-08 retrieval and ranking | PARTIAL — opt-in lexical ranking of caller-supplied passages; retrieval remains missing |
| AI-09 grounded explanations | PARTIAL — opt-in verbatim excerpt and reference; claim verification remains missing |
| AI-10 text-to-speech | PARTIAL — isolated Azure REST adapter; endpoint and real synthesis pending |
| AI-11 evaluation and cost monitoring | PARTIAL — protected metrics and precomputed OCR evaluation |
| AI-12 integration and deployment | PARTIAL — base Dockerfile and readiness documentation; image build and deployment unverified |

The service must remain private. Optional bearer authentication, per-process validated-operation limits and deadline parsing now exist. Provider policy checks exist in the internal orchestrator, but HTTP operations remain disabled and no successful NestJS inference integration exists. Request limits on undeclared bodies are enforced as downstream code consumes chunks; enforce proxy limits before deployment. No real data should be sent for processing.

### AI-01 verification

On Windows with bundled Python 3.12.14, the project-local `.venv` was created and the dependency lock generated after installing the lightweight packages. `pip check`, Ruff lint, Ruff format check, and strict Mypy passed. Pytest passed 28 tests with 97% measured statement coverage; coverage does not establish production security or future capability correctness. The test suite emits one Starlette deprecation warning about the HTTPX TestClient transport. An actual Uvicorn process bound to `127.0.0.1:8000`: `/health`, `/health/live`, `/health/ready`, `/docs`, `/redoc`, and `/openapi.json` returned 200; `/v1/facts/extract` returned 404. The process was stopped after the check.

AI-01 is a working foundation with limitations rather than deployment-ready: request limits for bodies without Content-Length apply while the downstream application consumes the stream; inbound concurrency is not yet bounded; HTTPX pool limits do not constitute AI worker limits; production network isolation is not implemented and bearer authentication has not received an independent security review; the lock was not tested on Linux. AI-02 adds a `/v1/facts/extract` compatibility alias alongside `/internal/facts`; full successful response and provider integration remain unverified. No existing NestJS code or the uncommitted audit work was modified by this phase.

## AI-02: authenticated contract foundation (partial)

Implemented disabled-by-default internal routing, bearer service authentication with optional previous credential, strict Pydantic request/response models, metadata/deadline checks, provider allowlist intersection, reference syntax validation, per-process concurrency controls and sanitized error responses. Six `/internal` operations and the NestJS `/v1/facts/extract` alias validate requests and return `503 CAPABILITY_DISABLED` with `retryable: false`; no inference is implemented. See `docs/SERVICE_AUTHENTICATION.md`, `docs/INTERNAL_API_CONTRACTS.md`, `docs/REQUEST_VALIDATION.md`, `docs/ERROR_CODES.md`, and `docs/BACKEND_COMPATIBILITY.md`.

Verification on Windows/Python 3.12.14: pip check, Ruff, formatting and strict Mypy passed; 63 pytest tests passed with 92% statement coverage, including 35 contract tests, with one Starlette TestClient deprecation warning. Local Uvicorn checks returned 401 without credentials, 422 for invalid authenticated payloads and 503 for valid authenticated payloads across the six internal routes and facts alias. An isolated test invoked the existing compiled NestJS facts client; it received `UNAVAILABLE` from the disabled response. A synthetic Python response also passed the actual compiled NestJS Zod validator. No model or real provider was called.

Limitations: the NestJS client retries generic 503 responses despite `retryable: false`, does not supply a provider policy or parse the error envelope, and no successful cross-service processing was tested. There is no durable idempotency, scoped file retrieval, DNS rebinding defense for future downloads, service-level TLS, verified provider consent, full multi-process admission control, or production security review. Future provider calls must require an explicit backend-authorized policy and use the deadline and concurrency controls. AI-02 is not production-ready, and AI-03 must preserve these fail-closed boundaries.


## AI-03: provider infrastructure (partial)

Implemented asynchronous Groq, Gemini, OpenAI and Ollama adapters, explicit provider configuration and policy intersection, fixed versioned prompts, strict local structured-output validation, bounded retries, process-local circuit breakers, deadlines, concurrency limits and provider-reported usage. Provider infrastructure is disabled by default. No HTTP operation invokes an LLM: the existing NestJS client cannot yet supply the required authorization policy. See `docs/LLM_PROVIDER_INFRASTRUCTURE.md`.

Verification on Windows/Python 3.12.14: 71 tests passed, with 87% statement coverage overall; Ruff lint and format, strict Mypy, and pip check passed. All four client constructors and cleanup were exercised with synthetic configuration, without inference. Provider tests use mocked SDK responses or HTTP transport. No provider credentials, live endpoints, models or real business data were used.

This is not completion of all AI-03 requirements. Live SDK/model compatibility, individual error and retry paths, broad concurrency and cancellation cases, source grounding, business-specific response validation, cost accounting, per-attempt telemetry, tokenizer-accurate accounting, and successful NestJS integration remain unverified or unimplemented. Cloud SDK responses are buffered before local output-size validation. Circuit state and concurrency limits are process-local. Infrastructure must not be used with real business data until authorization, privacy, grounding, production security and end-to-end behavior are reviewed. AI-04 remains pending.


## AI-04: ASR components (partial)

Added isolated Groq and optional local Whisper adapters, segment validation, conservative number candidates, and correction flags. The local adapter accepts an existing complete model directory only and serializes access to its worker thread. The Groq adapter requires explicit remote authorization. No adapter is connected to `/internal/asr`. This phase is not complete: secure audio retrieval, audio validation and preprocessing, provider routing, policy binding, end-to-end integration, metrics and evaluation remain outstanding. Neither live transcription nor recognition quality has been tested. FFmpeg and FFprobe were not available on PATH. See `docs/ASR_SERVICE.md`.


### AI-04 continuation

Added a disabled-by-default experimental local-only HTTP path, signed-reference host checks, public DNS address pinning and bounded downloads, FFprobe inspection, provider presence checks, and mocked endpoint tests. The optional faster-whisper 1.2.1 runtime was installed; no model or real audio was downloaded. FFprobe is absent. The HTTP request has no remote provider authorization policy, so the Groq adapter is not connected. The local inference thread cannot enforce a hard deadline and media decoding is not isolated; the feature is not production-ready. See `docs/ASR_SERVICE.md` for outstanding work.


## AI-05: document intelligence components (partial)

Added local image validation, native PDF text reading, conservative classification, labelled field candidates with source-page quotes, best-effort identifier masking, and a Tesseract subprocess adapter. The document endpoint remains disabled because parser isolation, private retrieval integration, sensitive-page filtering, scanned PDF rendering and safe end-to-end authorization are unfinished. Installed pypdf and Pillow; Tesseract was not found. Real native PDF extraction was tested using generated synthetic PDFs; OCR was tested only with a mocked subprocess, not a real OCR engine. See `docs/DOCUMENT_INTELLIGENCE.md`.


### AI-05 continuation

Added pypdfium2 page rendering, short-lived PDF and image workers with wall-clock timeouts (and POSIX CPU and address-space limits), a local page-by-page native text/OCR pipeline with manual-review fallback, and an offline evaluator for already-labelled predictions. Synthetic PDF parsing and rendering were exercised in real worker processes; OCR still has only mocked tests because Tesseract is unavailable. Windows worker memory, sensitive-page handling, retrieval and endpoint integration, hybrid-page OCR, provider fallback, full extraction and the complete evaluation metrics remain unfinished. The document endpoint remains disabled.


## AI-06: deterministic fact subset (partial)

Added disabled-by-default deterministic extraction for exact statements covering the four fields accepted by the existing NestJS AI client. The authenticated internal and compatibility paths return only source-grounded candidates; confirmed fields and unsupported wording are skipped. No provider is invoked. Both routes remain disabled unless explicitly configured. Existing contract limits prohibit nonempty corrections and clarifications. The requested multilingual, financial, contextual, correction/conflict, LLM-assisted and evaluation capabilities are not complete. See `docs/FACT_EXTRACTION_ENGINE.md`.


## AI-07: conversation recommendation foundation (partial)

Added a disabled-by-default authenticated `/internal/conversation` contract and deterministic policy operating on backend-supplied authorized actions, question references, confirmed fields and confirmation references. The policy returns IDs and reason codes only; it does not interpret messages, generate localized wording, change state or invoke LLMs. The current backend does not call this contract or provide an authoritative question list. Confirmation, localization, context and workflow integration, real-model evaluation and most requested AI-07 features remain pending. See `docs/CONVERSATIONAL_AI.md`.


### AI-07 continuation

Added backend-supplied English, Hindi and Marathi question wording to the stateless recommendation contract, a NestJS client that independently validates responses and wording, and an owner-scoped read-only recommendation service that rechecks the case snapshot. Compiled NestJS client calls to a local FastAPI instance passed using synthetic questions in all three languages. The existing conversation worker and user-facing flow remain disabled; no authoritative question registry, transactional application of recommendations, live database validation, financial readback, LLM generation or labelled evaluation exists. See `docs/CONVERSATIONAL_AI.md`.


### AI-07 text workflow continuation

Added a reviewed training-journey question registry, owner-only recommendation API, multilingual question wording and owner readback, source-grounded candidate confirmation, and an opt-in fenced text-turn worker with bounded retries. Isolated PostgreSQL and local FastAPI tests exercised concurrency, retries, English/Hindi extraction, Marathi abstention, preview, and explicit owner confirmation using synthetic data. Broader AI-07 conversation intelligence, financial and voice flows, additional journeys, human-reviewed translations and labelled evaluation remain incomplete. See `docs/CONVERSATIONAL_AI.md`.


## AI-10: speech synthesis adapter (partial)

Added an isolated Azure Speech REST adapter with explicit remote authorization, safe SSML construction, bounded WAV output validation, and safe configuration defaults. Mock HTTP tests use synthetic audio fixtures only. No credentials, actual voices, real synthesis or speech-quality evaluation were used. The internal TTS endpoint remains disabled because the existing contract does not deliver audio or carry provider authorization. Financial pronunciation, local fallback, backend voice workflow and evaluation remain pending. See `docs/TEXT_TO_SPEECH.md` and `docs/VOICE_PIPELINE.md`.


## AI-11: monitoring and evaluation subset (partial)

Added separately authenticated, opt-in Prometheus HTTP and LLM-provider attempt metrics, bounded labels, provider-reported token counters, a Decimal-only pricing utility, precomputed OCR evaluation and aggregate report export, and an explicit-baseline regression comparison. The two-sample OCR smoke fixture is synthetic with mock predictions and no measured latency; it is not model accuracy. A real Prometheus 3.16.0 process scraped the local service using synthetic credentials, and promtool validated the example configuration and alert rules. Grafana, OTel, real models, paid providers, live costs, benchmarks and most requested module evaluators remain untested or unimplemented. See `docs/AI_EVALUATION.md`, `docs/AI_MONITORING.md`, `docs/MODEL_REGRESSION.md`, and `docs/AI_BENCHMARKS.md`.

## AI-08 and AI-09 continuation (partial)

Added disabled-by-default deterministic lexical passage ranking and verbatim source excerpt responses, each requiring a second explicit feature flag. A later continuation added an opt-in local embedding adapter, an internal NestJS ranking client, snapshot eligibility filtering and exact excerpt checks. Embeddings have only been tested with a synthetic injected model. These do not yet provide vector storage, authoritative source authorization, repository-backed eligibility, semantic retrieval, claim verification or a connected NestJS recommendation workflow. See `docs/PASSAGE_RANKING_AND_EXPLANATION.md`.
