# Conversation API: implemented subset

- `POST /v1/cases/:caseId/turns`: owner-only JSON `{ "type":"TEXT", "text":"नमस्ते", "language":"hi", "expectedRevision":2 }`; requires `Idempotency-Key`; returns 202 and a pending job reference with `processingAvailable:false`.
- `GET /v1/cases/:caseId/turns`: owner or assigned reviewer; `limit` 1–100, optional UUID `cursor`, `type`, and `status`.
- `GET /v1/cases/:caseId/turns/:turnId`: scoped turn detail.
- `GET /v1/jobs/:jobId`: scoped sanitized job status.

Authentication is not yet usable and cookie mutations are blocked until CSRF is implemented. Multipart voice, clarification, retry, context, and transcript routes do not exist. No private storage paths or raw provider responses are returned.
