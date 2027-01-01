# Frontend/Backend Gaps

## Authentication

The backend has fail-closed authentication but no session issuance workflow. The frontend therefore has no live login success state and does not store fabricated tokens.

Required backend contract changes: complete registration/login, refresh/logout, CSRF token issuance and verifier, and security-reviewed Google OAuth if enabled.

## Storage and documents

No browser-safe upload, signed preview or download contract is implemented. Live controls show unavailable states rather than pretending that uploads succeeded.

Required contract: authenticated upload, private signed preview/download, processing status and deletion lifecycle.

## AI and evaluation

The frontend never presents synthetic AI decisions as authoritative. Text turns, facts and readiness remain demo-only until workers and verified evaluation sources exist.

Required contract: worker-backed turn processing, stale-result validation, authoritative evaluated decisions and verified source citations.

## Reports

The frontend renders an explicitly fictional pack layout. Live export and PDF download are unavailable until a real report pipeline exists.

## Suggested live integration sequence

1. Complete and test session/CSRF issuance.
2. Add UI authentication gating to `/v1/auth/me`.
3. Enable journey and case queries.
4. Enable fact proposals and resolution after CSRF testing.
5. Enable evidence/document APIs after private storage contracts are secured.
6. Enable decisions and exports only after source/evaluation verification.
