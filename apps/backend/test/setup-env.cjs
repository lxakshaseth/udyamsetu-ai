// Tests must not read or use a developer's Supabase credentials.
process.env.SUPABASE_URL = '';
process.env.SUPABASE_PUBLISHABLE_KEY = '';
process.env.SUPABASE_SECRET_KEY = '';
process.env.SUPABASE_JWT_ISSUER = '';
process.env.SUPABASE_JWKS_URL = '';
process.env.GOOGLE_AUTH_ENABLED = 'false';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAME_SITE = 'lax';
// Jest suites use an explicit TEST_DATABASE_URL when a database is needed.
process.env.DATABASE_URL = '';
process.env.DIRECT_URL = '';
