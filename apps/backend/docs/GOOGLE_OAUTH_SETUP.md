# Google OAuth setup

Google OAuth is not implemented and causes startup to fail if `GOOGLE_AUTH_ENABLED=true`. No callback, state, PKCE, token exchange or redirect flow exists. Do not configure a production provider against this application until the missing implementation and security tests are complete. Supabase should manage Google provider credentials when that work is implemented; do not place Google client secrets in this backend.

