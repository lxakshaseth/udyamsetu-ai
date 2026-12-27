# Fact API: implemented subset

- `GET /v1/cases/:caseId/facts` returns the owner's current snapshot and up to 100 unresolved candidates.
- `GET /v1/cases/:caseId/facts/candidates` returns the same unresolved candidate subset.
- `POST /v1/cases/:caseId/facts/proposals` requires an owner, an Idempotency-Key and `{ "field":"active_sites", "value":2, "unit":"sites", "expectedRevision":1 }`.
- `PATCH /v1/cases/:caseId/facts` requires an owner, an Idempotency-Key and a batch such as `{ "expectedRevision":1, "actions":[{"action":"CORRECT","candidateId":"uuid","value":2,"unit":"sites","reason":"Corrected count"}] }`.

Only CONFIRM, CORRECT and REJECT manual-candidate actions are implemented. A changed revision returns `evaluation: PENDING`; no readiness decision is generated. Cookie mutations remain blocked until CSRF is implemented. Current authentication cannot yet issue sessions. Reviewer fact access, historical filters, pagination and complete response schemas are not implemented.
