# UdyamSetu AI backend

This NestJS foundation supports an application preparation platform. Its business workflows are incomplete and it does not make official decisions. The frontend, backend and future FastAPI service are independent applications; only the backend will write business records.

## Setup

Requires Node.js 24 LTS and npm. From PowerShell or a Linux shell, change to `apps/backend` and run `npm ci`. In PowerShell, run `Copy-Item .env.example .env` (Linux: `cp .env.example .env`). Edit `.env` as needed. Database configuration is required for readiness and database operations. Supabase configuration is optional, but authentication session issuance is not implemented. AI connectivity is optional and disabled by default. Never commit credentials. Set `SWAGGER_ENABLED=false` in production unless public documentation is explicitly intended.

Run `npm run start:dev`, or `npm run build` then `npm run start:prod`. The default port is 4000. Set `CORS_ORIGINS` to a comma-separated list of exact allowed HTTP origins. The server validates environment configuration at startup. JSON and URL-encoded bodies are limited to 1 MB; `MAX_FILE_SIZE_MB` is reserved for future upload implementation.

## Endpoints

- `GET /v1/health` service status
- `GET /v1/health/live` process liveness
- `GET /v1/health/ready` readiness of implemented dependencies
- `/docs` Swagger UI and `/docs-json` OpenAPI JSON when enabled

Readiness checks PostgreSQL and returns 503 when it is unconfigured or unreachable. The internal FastAPI adapter is disabled by default and has no worker. Supabase Storage is not implemented; AI must not write business records or make final compliance decisions.

## Conventions and security

Responses use a `success`, `message`, `data` or `error`, and `meta` envelope. Metadata contains the request ID and timestamp. Invalid DTO fields yield 422 with field-level details, malformed JSON yields 400, and unexpected errors are sanitized. A valid `X-Request-ID` is propagated; otherwise one is generated. Request logs omit bodies and headers. HTTP security headers, origin allowlisting and in-memory throttling are enabled. In-memory limits are per process and do not enforce a shared quota across instances; production deployments need a shared rate-limiting solution. Configure trusted proxy handling deliberately before deployment behind a proxy.

## Development and tests

Run `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test`, and `npm run test:e2e`. `npm run test:watch`, `npm run test:cov`, and `npm run format` are also available. If startup fails, check the reported environment variable names, port availability, Node version, and installed dependencies. No external services are needed.

## Layout and scope

`src/config` validates settings; `src/common` contains HTTP conventions; `src/modules` contains the partially implemented business APIs. Prisma schema and migrations are present. Session issuance, processing workers, authoritative evaluation and private storage remain incomplete.

## Database integration (Part 02 in progress)

See [database architecture](docs/DATABASE.md), [relationship diagram](docs/DATABASE_ERD.md), and [Supabase setup](docs/SUPABASE_SETUP.md). Configure `DATABASE_URL` for runtime and `DIRECT_URL` for migration use. Readiness returns 503 until a database is reachable. The fictional F1 seed requires an isolated non-production database and explicit confirmation; no Supabase Auth accounts are created.

## Authentication work in progress

See [authentication status](docs/AUTHENTICATION.md). No login or session-creation endpoint exists; do not deploy this foundation as a complete authentication system.

## Case management work in progress

See [case management status](docs/CASE_MANAGEMENT.md) and [implemented routes](docs/CASE_API.md). Part 03 does not yet provide user login, and lifecycle and deletion actions remain unimplemented.

## Conversation work in progress

See [conversations](docs/CONVERSATIONS.md) and [conversation API](docs/CONVERSATION_API.md). Text turns are queued but processing is disabled; voice and audio storage are not implemented.

## Document and evidence work in progress

See [document management](docs/DOCUMENT_MANAGEMENT.md), [document API](docs/DOCUMENT_API.md), and [evidence management](docs/EVIDENCE_MANAGEMENT.md). Owner-scoped metadata reads and pending mappings are implemented; no uploads or private storage integration exist.

## Fact management work in progress

See [fact management](docs/FACT_MANAGEMENT.md), [fact API](docs/FACT_API.md), and [revision workflow](docs/REVISION_WORKFLOW.md). The implemented path is limited to explicitly enabled fictional training fields and manual candidates; authoritative evaluation and evidence confirmation are not implemented.

## Rule and evaluation work in progress

See [rule engine](docs/RULE_ENGINE.md) and [training scenarios](docs/TRAINING_SCENARIOS.md). Synthetic preview output is not an authoritative decision and cannot authorize drafts.

## Integration status

See [API inventory](docs/API_INVENTORY.md), [final integration report](docs/BACKEND_FINAL_REPORT.md), [AI integration](docs/AI_INTEGRATION.md), [report samples](docs/REPORT_GENERATION.md), and [review intake](docs/HUMAN_REVIEW.md). Run `npm run openapi:generate` to regenerate the checked-in OpenAPI document from the application. The AI status endpoint requires authentication and reports configuration, not connectivity. Readiness uses a bounded database probe; see `DATABASE_HEALTH_TIMEOUT_MS`.
