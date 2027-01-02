# Conversation API: implemented subset

- `POST /v1/cases/:caseId/turns`: owner-only JSON `{ "type":"TEXT", "text":"नमस्ते", "language":"hi", "expectedRevision":2 }`; requires `Idempotency-Key`; returns 202 and a pending job reference. `processingConfigured` reports whether the worker is configured; `processingAvailable` remains false because connectivity has not been independently verified.
- `GET /v1/cases/:caseId/turns`: owner only; reviewer access is disabled; `limit` 1–100, optional UUID `cursor`, `type`, and `status`.
- `GET /v1/cases/:caseId/turns/:turnId`: scoped turn detail.
- `GET /v1/jobs/:jobId`: scoped sanitized job status.
- `GET /v1/cases/:caseId/turns/:turnId/recommendation`: owner-only, read-only question or candidate readback for a reviewed F1 training journey. Returns 503 if the internal AI service is unavailable.

Authentication is not yet usable and cookie mutations are blocked until CSRF is implemented. Multipart voice, clarification, retry, context, and transcript routes do not exist. No private storage paths or raw provider responses are returned.

When a recommendation includes `confirmation.candidateId`, the owner can explicitly confirm, correct or reject it using `PATCH /v1/cases/:caseId/facts` with the displayed expected revision and an idempotency key. A proposed correction requires the existing correction value and reason. The recommendation endpoint itself does not change facts. Worker processing is opt-in and supports a narrow text extraction subset; voice jobs are not processed. The AI-service conversation and fact flags must also be enabled.
