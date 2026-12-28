# Case management: work in progress

This module currently supports training-journey discovery, owner-scoped case creation and listing, scoped case retrieval, history, snapshot comparison and saved-evaluation progress. The endpoints require the global authentication guard; Part 03 has no working session issuance, so real browser users cannot yet use them. No government decision or rule evaluation is made here.

Creation accepts only a published, effective training ruleset. A single transaction reserves an idempotency key, obtains a database sequence value, creates the case and revision-zero snapshot, and inserts its audit event. Sequence values can have gaps. The incremental migration adds `metadata_version` but no endpoint currently updates it. A reference is not an authorization credential.

Owners can access their own cases. Reviewers can access assigned cases only within an unrevoked assignment's validity period; maintainers cannot access private cases. Deleted and deletion-pending cases are hidden. The services are not yet a complete resumable workspace: evidence summaries, escalations and action lists are missing. Avoid deploying these APIs until the outstanding security, authentication and lifecycle work has been completed.

Current case and progress responses withhold readiness and requirement results until authoritative decision inputs can be verified. Historical comparison remains explicitly historical.

Because authoritative readiness verification is not yet available, a stored READY case status is returned as null by case list and workspace reads. Callers must not infer readiness from historical records; `evaluationStatus` is UNAVAILABLE until verification exists.
