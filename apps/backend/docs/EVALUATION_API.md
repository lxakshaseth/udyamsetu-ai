# Evaluation API: fail-closed availability only

`GET /v1/cases/:caseId/decision` requires an authenticated case owner. It reports PENDING when a current revision has an active evaluation job and UNAVAILABLE otherwise. It returns null route and readiness because source, evidence and freshness verification do not yet exist. Reviewer access is not implemented. Existing authentication cannot issue user sessions. Manual reevaluation, history and comparison endpoints are not implemented.
