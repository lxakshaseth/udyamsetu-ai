# API inventory

Generated from the NestJS OpenAPI document in test configuration. 33 operations are registered.

Public routes: the three health endpoints. All other routes require an authenticated session; roles and resource scopes are enforced by the application and are not fully expressed in OpenAPI. Mutating cookie requests remain blocked by the unfinished CSRF protocol. Authentication cannot currently issue sessions. See module documentation for exact limitations.

| Method | Path | Group | Summary |
| --- | --- | --- | --- |
| GET | /v1/ai/status | AI | Get AI configuration status; remote connectivity is not checked |
| GET | /v1/auth/me | auth | Get the current authenticated profile |
| GET | /v1/cases | cases |  |
| POST | /v1/cases | cases | Create a fictional training case |
| GET | /v1/cases/{caseId}/decision | evaluations | Get current evaluation availability; decision verification is not implemented |
| GET | /v1/cases/{caseId}/documents | documents | List owner-scoped document metadata |
| GET | /v1/cases/{caseId}/documents/{documentId} | documents | Get owner-scoped document metadata |
| GET | /v1/cases/{caseId}/evidence | evidence |  |
| GET | /v1/cases/{caseId}/evidence/{evidenceId} | evidence |  |
| GET | /v1/cases/{caseId}/evidence/checklist | evidence | Read pending mappings; verified evaluation unavailable |
| POST | /v1/cases/{caseId}/evidence/mappings | evidence |  |
| GET | /v1/cases/{caseId}/facts | facts | Read owner-scoped facts and unresolved candidates |
| PATCH | /v1/cases/{caseId}/facts | facts | Confirm, correct or reject manual candidates |
| GET | /v1/cases/{caseId}/facts/candidates | facts |  |
| POST | /v1/cases/{caseId}/facts/proposals | facts | Create a manual training fact candidate |
| GET | /v1/cases/{caseId}/pack | reports | Get decision pack availability; verified evaluations are not yet implemented |
| GET | /v1/cases/{caseId}/reviews | reviews | List owner review requests |
| POST | /v1/cases/{caseId}/reviews | reviews | Record an owner review request; reviewer processing is unavailable |
| GET | /v1/cases/{caseId}/turns | conversations |  |
| POST | /v1/cases/{caseId}/turns | conversations | Queue a text message for configured processing |
| GET | /v1/cases/{caseId}/turns/{turnId} | conversations |  |
| GET | /v1/cases/{caseId}/turns/{turnId}/recommendation | conversations | Get a reviewed training conversation recommendation |
| GET | /v1/cases/{id} | cases |  |
| GET | /v1/cases/{id}/compare | cases |  |
| GET | /v1/cases/{id}/history | cases |  |
| GET | /v1/cases/{id}/history/{revision} | cases |  |
| GET | /v1/cases/{id}/progress | cases |  |
| GET | /v1/health | health | Service status |
| GET | /v1/health/live | health | Process liveness |
| GET | /v1/health/ready | health | Readiness of active dependencies |
| GET | /v1/jobs/{jobId} | jobs | Get sanitized job status |
| GET | /v1/journeys | journeys | List available training journeys |
| GET | /v1/journeys/{id} | journeys | Retrieve an available training journey |
