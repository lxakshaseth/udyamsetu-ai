# Authentication: work in progress

This is an incomplete, fail-closed foundation, not a working sign-in system. Health routes are public; application controllers require authentication by default. `GET /v1/auth/me` checks a Supabase access JWT against a trusted project-derived JWKS, issuer, audience and allowed algorithms, then looks up an unexpired, unrevoked session and active user in PostgreSQL. No implemented endpoint creates sessions, so users cannot currently sign in. Never insert sessions manually as a substitute for the missing flows.

The Supabase client factory creates a fresh public-key client with persistent sessions, automatic token refresh and URL session detection disabled. No password or token is stored in the new session table. The server rejects requests with both cookie and bearer credentials. Cookie-authenticated mutations fail closed because CSRF token issuance and validation are not implemented.

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` together. Issuer and JWKS overrides, if set, must match the project URL. `SUPABASE_JWT_AUDIENCE` defaults to `authenticated`. `COOKIE_SECURE=true` is required in production or with `COOKIE_SAME_SITE=none`. Never expose server secrets to browsers. The listed callback, CSRF and OAuth environment variables are reserved and do not enable those features yet.

Missing: registration, login, session creation and rotation, logout and provider revocation, profile synchronization, email verification, password recovery and change, CSRF tokens, OAuth, account-specific limits, audit events, provider integration tests and complete JWT tests. Do not use this foundation as production authentication.
