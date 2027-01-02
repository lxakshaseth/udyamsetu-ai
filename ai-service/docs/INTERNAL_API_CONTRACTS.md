# Internal API contracts

When explicitly enabled, all seven paths below require bearer service authentication. JSON `Content-Type` is mandatory. Each validates a typed request, checks metadata and limits, and returns `503 CAPABILITY_DISABLED` with `retryable: false`; no successful inference response is produced. The 200 response schemas in the OpenAPI snapshot describe provisional future data shapes, not currently available functionality.

| Path | Required operation-specific fields | Future response schema |
| --- | --- | --- |
| `/internal/asr` | `turnId`, `audioReference`, `languageHints`; optional `mimeType` | `AsrResponse` |
| `/internal/facts` | `turnId`, `transcript`, `language`, `allowedFields`, `context`; optional policy/units | `FactsResponse` |
| `/v1/facts/extract` | Existing NestJS facts shape | `FactsResponse` |
| `/internal/document` | `documentId`, `documentReference`, `mimeType`, `documentType`, `languageHints`, `allowedFields` | `DocumentResponse` |
| `/internal/rank` | `question`, `language`, unique authorized `passages` | `RankingResponse` |
| `/internal/explain` | `evaluationId`, `outputLanguage`, decision and allowlisted facts, passages and actions | `ExplanationResponse` |
| `/internal/tts` | `evaluationId`, `language`, `text`, approved voice identifier | `TtsResponseMetadata`; binary transport remains undecided |

Common JSON fields are `requestId`, `schemaVersion: "1.0"`, `caseId`, `inputRevision`, and `processingVersion` (required by facts/ASR/document; defaults to 1 for other preliminary contracts). Optional `correlationId`, `operationId` and `deadlineAt` are checked against matching headers when provided. No client-generated business entity IDs are invented. Known fields and languages are restricted and extra fields are rejected.

An internal request may specify a provider policy for relevant preliminary operations. Missing policy never grants provider permission; there is no inference path. `docs/internal-ai.openapi.json` is generated with a synthetic test secret and enabled contracts, so it documents routes that are absent under default settings. No real secret is embedded. Python response validation helpers check correlation, field membership, unit/type and source quote, page/region relationships, passage membership and explanation citation/action membership. They do not prove a natural-language explanation is grounded and are not currently wired to any provider output.
