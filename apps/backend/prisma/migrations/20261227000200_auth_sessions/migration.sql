CREATE TABLE app.auth_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES app.users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_user_id_expires_at_idx ON app.auth_sessions(user_id, expires_at);
REVOKE ALL ON app.auth_sessions FROM PUBLIC;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON app.auth_sessions FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON app.auth_sessions FROM authenticated; END IF;
END $$;
