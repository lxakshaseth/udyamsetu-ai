# AI service integration report

Verdict: **PARTIALLY_IMPLEMENTED; NOT READY for production**. A full three-application release cannot be established from this checkout: the frontend is absent, several AI capabilities are missing or incomplete, and the local Docker engine is unavailable.

| Module | Status | Evidence and remaining work |
| --- | --- | --- |
| AI-01 foundation | IMPLEMENTED_UNVERIFIED for production | Local health and lifecycle tests; deployment isolation and resource controls need review. |
| AI-02 internal API | PARTIALLY_IMPLEMENTED | Authenticated, disabled-by-default routes exist; unsupported operations return typed errors. See [contracts](INTERNAL_API_CONTRACTS.md). |
| AI-03 providers | PARTIALLY_IMPLEMENTED | Adapters and policy exist; live credentials, model availability and quality are unverified. |
| AI-04 speech | PARTIALLY_IMPLEMENTED | Experimental local path; no real speech quality measurement or available FFprobe on PATH. |
| AI-05 document | PARTIALLY_IMPLEMENTED | Synthetic PDF workers tested; production endpoint and real OCR remain incomplete. |
| AI-06 facts | PARTIALLY_IMPLEMENTED | Conservative deterministic subset; multilingual and contextual extraction incomplete. |
| AI-07 conversation | PARTIALLY_IMPLEMENTED | Training journey, confirmation and opt-in worker tested with synthetic isolated data; broader user journeys and evaluation remain. |
| AI-08 retrieval | MISSING | No verified retrieval, vector indexing or ranking pipeline. |
| AI-09 grounding | MISSING | No verified grounded explanation and citation pipeline. |
| AI-10 TTS | PARTIALLY_IMPLEMENTED | Isolated adapter with mock transport; no real synthesis or integrated endpoint. |
| AI-11 evaluation and monitoring | PARTIALLY_IMPLEMENTED | Protected metrics and real local Prometheus scrape; synthetic precomputed OCR scoring only. |
| AI-12 integration | PARTIALLY_IMPLEMENTED | Base container and deployment guidance added; image build, real infrastructure and production security remain unverified. |

The current change fixes an evaluation regression-comparison defect: reference dataset identity is hashed independently from predictions, allowing meaningful comparisons while detecting changed references. It also packages the evaluation module, adds a base container definition and corrects stale README and architecture claims. The container has not been built or run. See [evaluation](AI_EVALUATION.md), [monitoring](AI_MONITORING.md), [readiness](PRODUCTION_READINESS.md), and [progress](../AI_SERVICE_PROGRESS.md) for test evidence and limitations. Model accuracy, provider costs, capacity, real audio, Grafana startup, production Supabase integration and container image size are NOT_EVALUATED. The two-sample OCR fixture is synthetic arithmetic, not model performance.

The backend remains authoritative for business data and eligibility. Never infer that disabled or unavailable routes provide a working model. No production deployment, destructive migration or remote push has been performed.

## Verification in this pass

On Windows, Python 3.12.14: `python -m pytest --cov=app --cov=evaluation --cov-report=term:skip-covered -q` passed **158 tests**, with **85% combined app and evaluation statement coverage**. Ruff lint and format checks, strict Mypy, and `pip check` passed. NestJS `npm run build`, `npm run typecheck`, and its default unit suite (23 suites, 130 tests) passed. A wheel build attempted with `--no-build-isolation` failed because setuptools is not installed in the existing virtual environment; the Docker build uses pip's normal isolated build path, which remains unverified. Docker Compose client is installed but its engine was unreachable. The requested `--module all --mode mock` evaluation had no supplied dataset and returned NOT_EVALUATED for every module. No latency or production load benchmark was performed.
