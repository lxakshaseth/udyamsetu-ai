# API verification

The internal router is registered only when explicitly enabled and uses bearer service authentication. `/metrics` has separate optional authentication. The health routes are unauthenticated and should be network-restricted. The following describes code and synthetic tests, not real provider execution.

| Method and path | Status | Compatibility and limitations |
| --- | --- | --- |
| GET `/health`, `/health/live`, `/health/ready` | Local lifecycle tests | Readiness is initialization plus conservative capability flags, not proof of upstream or model quality. |
| POST `/internal/facts`, `/v1/facts/extract` | Opt-in deterministic subset tested | Compatibility alias used by NestJS; only supported training fields and exact statements. |
| POST `/internal/conversation` | Opt-in deterministic recommendation tested | Backend supplies authorized context; training workflow only. |
| POST `/internal/asr` | Experimental local path | Mock-tested; real media/model and backend integration unverified. |
| POST `/internal/rank`, `/internal/explain` | Experimental, opt-in deterministic paths | Caller-authorized passage ranking and verbatim excerpt only; see [limitations](../PASSAGE_RANKING_AND_EXPLANATION.md). |
| POST `/internal/document`, `/internal/tts` | Unavailable | Typed validation and error response; no successful processing. |
| GET `/metrics` | Optional, separate bearer | Local authenticated Prometheus scrape previously verified; deployment access unverified. |

See [internal contracts](../INTERNAL_API_CONTRACTS.md) and [conversation workflow](../CONVERSATIONAL_AI.md). Durable idempotency, full shared contract and production storage integration are not established.
