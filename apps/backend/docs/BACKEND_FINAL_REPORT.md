# Backend integration report

## Status

The backend is not ready for staging or production. It has usable foundation code and synthetic isolated tests, but authentication cannot issue sessions, cookie CSRF is incomplete, and private storage, processing workers, authoritative evaluation, draft authorization, real exports and review resolution are missing. No live Supabase or FastAPI integration was tested. See [requirements traceability](REQUIREMENTS_TRACEABILITY.md) and the repository-level `BACKEND_PROGRESS.md` for prior-part details.

This pass added a bounded, shared database readiness probe; an authenticated AI status endpoint that explicitly reports disabled or unverified without contacting a provider; a generated OpenAPI document and route inventory; and corrected misleading README and checklist descriptions. Timed-out Prisma probes are not cancelled; at most one underlying health probe remains in flight until it settles. Configure driver connection/query timeouts as an additional deployment safeguard.

## Inventory

- 32 application operations in the generated OpenAPI document; unique operation IDs were checked. This count excludes the Swagger UI and JSON infrastructure routes. The OpenAPI document does not yet fully describe resource authorization, CSRF or response schemas.
- 24 Prisma models; nine version-controlled migration directories.
- 65 non-test TypeScript files under `src` and five colocated `*.spec.ts` files at audit time. `test/` and `scripts/` are excluded from this source count.
- OpenAPI: `docs/openapi.json`; routes: `docs/API_INVENTORY.md`. Regenerate with `npm run openapi:generate`.

## Verification

- A clean `npm ci` succeeded in an isolated temporary directory. npm reported package install scripts not covered by its allowScripts policy; Prisma client generation was separately run in the working project.
- Prisma schema validation and client generation, TypeScript, lint and build passed. The deprecated Prisma `multiSchema` preview warning remains.
- The unit coverage run passed 101 tests in 17 suites. Statement/branch/function/line coverage was 34.81% / 43.41% / 33.92% / 34.09%. This run explicitly excludes database and HTTP end-to-end suites and is not a complete integration coverage measure.
- HTTP end-to-end tests passed 16 tests, including anonymous protection of the new AI status endpoint and readiness returning 503 without a database. They did not cover authenticated application flows.
- Database tests were not rerun in this pass. In the immediately preceding Part 11 work, all nine migrations and synthetic seed ran on an isolated PostgreSQL 18 instance and 38 integration tests passed. No production migration was performed.
- Offline synthetic report samples were generated and inspected in prior work; they are not production reports. No report or storage pipeline was tested in this pass.
- Synthetic predicate microbenchmark, 100 iterations: means of 0.114, 0.159, 0.196 and 0.601 ms for 10, 50, 100 and 500 rules respectively. These are local in-memory preview measurements, not end-to-end or database latency. No query optimization benchmark was performed.
- A live npm audit reported seven advisories: three moderate and four high. `npm audit --omit=dev` reported four high advisories associated with Prisma and its transitive packages. npm suggested major-version upgrades to Prisma and the Nest CLI; these were not applied without compatibility work. npm also reported deprecated transitive packages. Audit results may change.
- Docker CLI was present but could not connect to its daemon. No Docker build, deployment, live external provider, restore drill, load test, Postman collection or CI run was verified.
- Full F1 acceptance workflows, R1–R10 and DEMO-01 end-to-end workflows remain unimplemented or blocked; synthetic preview tests are not acceptance evidence. `GET /docs` and `/docs-json` were exercised by the HTTP suite; the app was initialized in the test harness rather than launched as a separate deployment.

## Readiness matrix

| Area | State | Reason |
| --- | --- | --- |
| Backend development | PARTIALLY_READY | Builds and isolated suites run, but key workflows are unfinished. |
| Local or hackathon demonstration | PARTIALLY_READY | Fictional rule and report samples exist; authenticated complete journeys do not. |
| Frontend integration | PARTIALLY_READY | Health and documented partial APIs exist; normal sign-in, workers and final decisions do not. |
| Python AI service development | PARTIALLY_READY | Preliminary facts contract and disabled client exist; compatibility and provider policy are unverified. |
| Staging and production | BLOCKED | Missing auth, storage, authoritative decisions, lifecycle controls, security review and verified deployment. |
| Docker, CI and restoration | NOT_VERIFIED | No successful build/run, CI execution or isolated restore drill in this pass. |

Prioritize completing session issuance and CSRF, then storage and worker lifecycle, reviewed rule/source publication and authoritative evaluation, and only then secure exports and human-review resolution. Reassess dependency advisories and production configuration before deployment.
