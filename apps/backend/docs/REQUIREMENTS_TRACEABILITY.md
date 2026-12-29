# Requirements traceability (integration audit)

States are evidence-based snapshots: `IMPLEMENTED_AND_VERIFIED`, `IMPLEMENTED_NOT_VERIFIED`, `PARTIALLY_IMPLEMENTED`, `MISSING`, or `BLOCKED_BY_EXTERNAL_DEPENDENCY`. Partial entries must not be interpreted as complete workflows. Routes are listed in [API_INVENTORY.md](API_INVENTORY.md).

| Feature | State | Evidence and limitations |
| --- | --- | --- |
| HTTP foundation, validation, liveness | IMPLEMENTED_AND_VERIFIED | `src/app.setup.ts`, `src/common/http.ts`, `test/app.e2e.spec.ts`; configured readiness deadline has unit tests. |
| Database schema, revisions and migrations | PARTIALLY_IMPLEMENTED | `prisma/schema.prisma`, nine migrations and `test/*.database.integration.spec.ts`. Nine migrations and 38 tests were run on isolated PostgreSQL in Part 11; production/Supabase privileges are unverified. |
| Authentication and CSRF | PARTIALLY_IMPLEMENTED | `src/modules/auth`; token/session checks exist; registration, login, session issuance, refresh and full CSRF are missing. No authenticated user workflow was verified end to end. |
| Owner case creation, list and history | PARTIALLY_IMPLEMENTED | `src/modules/cases`, `test/cases.database.integration.spec.ts`; training-only. Dashboard and lifecycle remain missing. |
| Text conversation | PARTIALLY_IMPLEMENTED | `src/modules/conversations`, `test/conversations.database.integration.spec.ts`; jobs are queued, no worker. Voice and clarification are missing. |
| Document metadata and pending evidence mapping | PARTIALLY_IMPLEMENTED | `src/modules/documents`, `src/modules/evidence`, `test/documents.database.integration.spec.ts`; upload, private storage, processing and evidence acceptance are missing. |
| Training fact proposals and confirmation | PARTIALLY_IMPLEMENTED | `src/modules/facts`, `test/facts.database.integration.spec.ts`; supported manual fields only, no AI candidate pipeline or completed reevaluation. |
| Predicate interpretation | IMPLEMENTED_AND_VERIFIED | `src/modules/rules/engine/predicate-evaluator.ts`, `test/predicate.spec.ts`; bounded training preview only. |
| Authoritative rule evaluation and publication | MISSING | No verified saved evaluation worker, source verification, production readiness or draft authorization. Decision endpoints deliberately withhold a decision. |
| FastAPI facts client | PARTIALLY_IMPLEMENTED | `src/modules/ai/ai-client.service.ts`, mocked contract tests; disabled by default, no worker, no live upstream or provider policy verification. |
| AI, Supabase Auth and Storage live integration | BLOCKED_BY_EXTERNAL_DEPENDENCY | No authorized isolated live provider credentials or verified service; do not use real user data. Some necessary implementation is also missing. |
| Case report/export pipeline | MISSING | `src/modules/reports` only returns decision availability. Offline fictional illustrations are not case reports; no secure export storage/download or worker. |
| Owner review intake | PARTIALLY_IMPLEMENTED | `src/modules/reviews`, `test/reviews.database.integration.spec.ts`; assignment, resolution, clarification, notifications and reevaluation missing. |
| Docker build, CI, deployment and recovery | NOT_VERIFIED | Docker daemon unavailable for this run; no completed deployment or restoration test. `NOT_VERIFIED` is a readiness designation rather than a feature-state value. |
