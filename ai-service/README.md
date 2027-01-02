# UdyamSetu AI Service

An independent FastAPI service for private AI processing, with typed settings, health checks, lifecycle-managed HTTP clients, authenticated internal routes and opt-in monitoring. Deterministic fact extraction and conversation recommendations are available only when explicitly enabled; experimental local speech processing and several other components are partial. The service does not own business records or eligibility decisions. See [progress and limitations](AI_SERVICE_PROGRESS.md), [backend compatibility](docs/BACKEND_COMPATIBILITY.md), and [production readiness](docs/PRODUCTION_READINESS.md).

Requires Python 3.12. Versions in `requirements.lock` were resolved on Windows/Python 3.12; cross-platform installation has not yet been verified. Setup preserves any existing `.env`.

Windows PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --no-access-log
```

If the Windows Python launcher cannot find 3.12, set `$env:AI_PYTHON` to an installed Python 3.12 executable and run `powershell -File scripts/setup.ps1`. On Linux:

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.lock
[ -e .env ] || cp .env.example .env
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --no-access-log
```

Health: `/health`, `/health/live`, `/health/ready`. Development documentation: `/docs`, `/redoc`, `/openapi.json`. Production docs are disabled by default. Keep the service private. Internal routes are absent by default; explicitly enabled routes require bearer service authentication, and unavailable operations return typed errors. Provider authorization and end-to-end security remain incomplete. The included Dockerfile is a base-only image: optional media tools, models and provider dependencies are not installed, and its build has not yet been verified.

Tests and quality checks are described in [development](docs/DEVELOPMENT.md); configuration and lifecycle limitations are in [configuration](docs/CONFIGURATION.md) and [architecture](docs/ARCHITECTURE.md). [Progress](AI_SERVICE_PROGRESS.md) records verified and outstanding work.

For internal contracts, authentication, and limitations see [service authentication](docs/SERVICE_AUTHENTICATION.md), [internal contracts](docs/INTERNAL_API_CONTRACTS.md), and [request validation](docs/REQUEST_VALIDATION.md). Use a strong secret in a secret manager and set `INTERNAL_API_ENABLED=true` only for isolated testing. No real inference is available.


ASR component status and limitations: [ASR service](docs/ASR_SERVICE.md). The ASR HTTP operation is disabled by default and its local-only path is experimental.


Document intelligence status: [Document intelligence](docs/DOCUMENT_INTELLIGENCE.md). The document HTTP operation remains disabled.


Fact extraction status: [Fact extraction](docs/FACT_EXTRACTION_ENGINE.md). The deterministic subset is disabled by default.


Conversation recommendation status: [Conversational AI](docs/CONVERSATIONAL_AI.md). An opt-in training text workflow and owner recommendation API are available; broader conversation features remain incomplete.


Speech synthesis status: [Text to speech](docs/TEXT_TO_SPEECH.md). The HTTP operation remains disabled.


Evaluation and monitoring status: [AI evaluation](docs/AI_EVALUATION.md) and [AI monitoring](docs/AI_MONITORING.md). Monitoring is disabled by default.
