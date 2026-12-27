# Conversations: work in progress

Text messages can be queued and read through protected case-scoped routes. Owner submissions atomically reserve an idempotency key, increment a per-case turn counter, persist the turn and a pending FACT_EXTRACTION job, update case activity and write a sanitized audit event. The confirmed business revision is not changed. The migration backfills counters and synchronizes them when turns are inserted by fixture/import code. Existing reviewer assignments govern reads.

Processing is disabled: pending jobs are not claimed and no assistant text, transcript or fact is generated. Setting AI_PROCESSING_ENABLED or CONVERSATION_WORKER_ENABLED to true currently fails startup. Authentication remains incomplete, so real users cannot establish a session. Cookie-authenticated mutation remains blocked by the unfinished CSRF protocol. This is not a production-ready conversation system.

Voice, storage, transcript correction, clarification, worker leases, retries, audio cleanup and most requested tests are not implemented. A preliminary bounded context builder is not connected to processing. Only English, Hindi and Marathi language tags are accepted; Hinglish can be supplied as text under a supported tag.
