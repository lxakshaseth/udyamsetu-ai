# Database architecture

The Prisma 6 schema maps business data to the private PostgreSQL `app` schema, with UUID identifiers, JSONB snapshots and UTC-aware timestamps. Prisma owns one shared client; it lazily opens connections and disconnects at application shutdown. Set connection and pool limits in the connection URL, including `connect_timeout`. Readiness is unavailable (503) if no database is configured or the query fails; liveness is independent.

The 23 tables are `users`, `assignments`, `journeys`, `cases`, `case_versions`, `turns`, `fact_events`, `sites`, `documents`, `jobs`, `evidences`, `sources`, `passages`, `rule_sets`, `rules`, `rule_passages`, `evaluations`, `requirement_results`, `exports`, `escalations`, `review_actions`, `audit_logs`, and `idempotency_keys`. Column definitions, keys, and ordinary indexes are documented directly in `prisma/schema.prisma`; supplementary checks, partial/exclusion constraints and triggers are in the SQL migrations. See [DATABASE_ERD.md](DATABASE_ERD.md).

Case versions have a composite key and an immutable trigger. Fact provenance and evidence links retain case identity through composite foreign keys. Evaluations reference exact snapshots and rule sets. The database has a ready-evaluation check for draft export rows, but stored evaluations are not yet authoritative and the check is not draft authorization. An exclusion constraint rejects overlapping active reviewer assignments. A GIN index supports passage full-text search. Audit and idempotency indexes support case history and cleanup. The actor, operation, and key unique constraint avoids nullable-case uniqueness loopholes; future mutation handlers must include case identity in the request hash and use one transaction for claiming the key, conditional revision update, snapshot, evaluation, audit, and result. Training-only case, conversation, fact and review intake mutations and a synthetic predicate preview exist; authoritative evaluation and workers remain unavailable.

Do not place secrets, transcripts or full business payloads in audit metadata or idempotency responses. Retention, controlled anonymization and deletion need a reviewed privileged workflow; the snapshot trigger intentionally blocks ordinary deletion. Published rule immutability and some cross-record authorization invariants require additional work before business writes are enabled.

Migrations are version controlled. Apply reviewed migrations with a direct/session connection, never a transaction pooler; do not reset existing databases. Prisma does not enforce ownership or automatically attach Supabase Auth identity. Only the backend may write business records.

Part 04 adds `app.cases.metadata_version` (not yet used for mutations) and `app.case_reference_seq`. The runtime role requires explicit sequence USAGE and appropriate table grants; the migration does not grant them automatically. Review grants for the selected runtime role before deployment.

Part 05 adds turn status, processing version, retry fields, a per-case turn counter and an optional case-scoped job-to-turn foreign key. Counter backfill and the insert trigger preserve existing fixture ordering. Review and test runtime role grants for migrations before deployment.

The pending-evidence migration adds a partial unique index for case, document, requirement and site, including null site values. Existing duplicate pending mappings must be reviewed before applying that migration to any populated database; no production migration was run.

Part 07 adds an optional self-referencing candidate resolution link, preserved original input fields, a decision reason and input revision, plus the EVALUATION job enum. A unique candidate link and a same-case foreign key help prevent double resolution and cross-case links. This migration does not make fact events fully append-only or implement privacy-aware deletion.

A separate partial unique index allows at most one active pending or processing EVALUATION job per case revision. There is still no evaluation worker or result integration.
