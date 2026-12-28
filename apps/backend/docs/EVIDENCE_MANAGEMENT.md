# Evidence management: work in progress

Evidence reads preserve document, confirmed-fact and site references, status and revision interval. The checklist reports pending mappings separately and withholds saved evaluation requirements and readiness until source, evidence and freshness verification are implemented. It never turns an upload or extraction into accepted evidence or treats an unverified result as current.

An owner may create a pending document mapping only for an applicable site-specific requirement already present in the current saved evaluation. The operation checks document/case identity, revision, page availability and idempotency, records a sanitized audit event, and does not change readiness or confirm evidence. Editing, accepting, invalidating and superseding evidence is not implemented. Site-specific mutation validation and historical authorization require further work. No decision engine is implemented.
