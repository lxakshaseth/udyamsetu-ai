# Document and evidence API: implemented subset

All routes require authentication; existing authentication cannot yet issue sessions. Only case owners are allowed to read these resources; reviewer access is intentionally unavailable until a document-level relevance policy exists.

- `GET /v1/cases/:caseId/documents`: paginated metadata, with optional documentType, status, siteId, requirementCode, search, sortBy and sortOrder.
- `GET /v1/cases/:caseId/documents/:documentId`: sanitized metadata.
- `POST /v1/cases/:caseId/evidence/mappings`: owner-only, requires an Idempotency-Key and `{ "documentId": "uuid", "requirementCode": "D1", "siteId": "uuid", "expectedRevision": 1 }`; creates a pending mapping only against an existing applicable saved requirement.
- `GET /v1/cases/:caseId/evidence`: revision-scoped and filterable evidence metadata.
- `GET /v1/cases/:caseId/evidence/:evidenceId`: evidence metadata.
- `GET /v1/cases/:caseId/evidence/checklist`: saved current evaluation and pending mappings.

Pagination metadata is not yet included in the response envelope. Upload, binary preview/download, mapping edits, deletion and retry endpoints are not implemented. No public storage URL or object key is returned.
