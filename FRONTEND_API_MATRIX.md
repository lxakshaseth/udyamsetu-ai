# Frontend API Capability Matrix

| Area | Classification | Frontend behavior | Backend evidence |
|---|---|---|---|
| Public health | LIVE_SUPPORTED | Live health checks can use `/v1/health/*` | `apps/backend/src/modules/health/health.module.ts` |
| AI status | LIVE_SUPPORTED | Live status can read configuration state | `apps/backend/src/modules/ai/ai-status.spec.ts` |
| Authentication profile | LIVE_PARTIAL | Login explicitly reports session issuance unavailable | `apps/backend/src/modules/auth/auth.module.ts` |
| Session login/logout/OAuth | BACKEND_BLOCKED | No fabricated session or credential flow | `BACKEND_PROGRESS.md` Part 03 |
| Training journeys | LIVE_PARTIAL | Journey selection UI and live fetching contract are prepared | `apps/backend/src/modules/journeys/journeys.module.ts` |
| Case list/create/history/compare | LIVE_PARTIAL | Live routes exist, but mutations require authenticated sessions and CSRF | `apps/backend/src/modules/cases/cases.module.ts` |
| Text conversations | LIVE_PARTIAL | UI supports text, but AI processing is disabled | `apps/backend/src/modules/conversations/conversations.module.ts` |
| Voice recording | DEMO_ONLY | Browser API contract is not connected to storage or worker | `apps/backend/docs/AUDIO_PROCESSING.md` |
| Fact proposals/resolution | LIVE_PARTIAL | Contract-ready UI; confirmation requires live auth and CSRF | `apps/backend/src/modules/facts/facts.service.ts` |
| Document metadata/read | LIVE_PARTIAL | Demo list and unavailable live upload state | `apps/backend/docs/DOCUMENT_API.md` |
| Document upload/preview | BACKEND_BLOCKED | No upload or private preview contract | `apps/backend/docs/SUPABASE_STORAGE.md` |
| Evidence mapping | LIVE_PARTIAL | Existing mapping endpoint does not accept evidence in production | `apps/backend/src/modules/evidence/evidence.service.ts` |
| Evaluation/decision | DEMO_ONLY | UI clearly labels status as fictional or unavailable | `apps/backend/src/modules/evaluations/services/decision-availability.service.ts` |
| Readiness pack/export | BACKEND_BLOCKED | Exports unavailable; no production renderer | `apps/backend/docs/REPORT_GENERATION.md` |
| Owner review intake | LIVE_PARTIAL | UI separated; reviewer assignment unavailable | `apps/backend/src/modules/reviews/reviews.service.ts` |
| Reviewer resolution | BACKEND_BLOCKED | Reviewer interface is explicitly unavailable | `apps/backend/docs/HUMAN_REVIEW.md` |
