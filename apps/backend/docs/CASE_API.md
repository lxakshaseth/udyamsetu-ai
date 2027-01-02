# Case API: implemented subset

All routes require authentication, which cannot yet be established through the application. `GET /v1/journeys` and `GET /v1/journeys/:id` list effective training journeys for owners. `POST /v1/cases` requires an owner, an `Idempotency-Key`, and `{ "journeyId": "uuid", "title": "Training application", "language": "en" }`. `GET /v1/cases` lists owner cases. `GET /v1/cases/:id`, `/:id/progress`, `/:id/history`, `/:id/history/:revision`, and `/:id/compare?from=1&to=2` expose the implemented read subset subject to case access checks. List and history currently support only page and limit; pagination metadata, requested filters, dashboard, and full OpenAPI examples are not yet implemented.

Cookie-based mutations remain blocked by the unfinished CSRF protocol. Do not bypass the guard for production testing. Missing and inaccessible case reads return 404.

Revision comparison deliberately returns `evaluationStatus: UNAVAILABLE`, `newlyMissing: null`, and null route/readiness changes until historical evaluations can be verified against reviewed sources and evidence. Snapshot fact and evidence-reference comparisons remain available to the owner. Reviewer access is disabled pending issue-scoped authorization.
