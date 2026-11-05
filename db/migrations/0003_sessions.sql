SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_identity.sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES gaia_identity.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX sessions_user ON gaia_identity.sessions(user_id,created_at DESC);
CREATE TABLE gaia_identity.refresh_tokens (
  token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
  session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  consumed_at timestamptz
);
CREATE INDEX refresh_session ON gaia_identity.refresh_tokens(session_id);
CREATE TABLE gaia_identity.access_tokens (
  token_hash text PRIMARY KEY CHECK(length(token_hash)=64),
  session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX access_session ON gaia_identity.access_tokens(session_id);
CREATE TABLE gaia_identity.rate_limits (
  key_hash text PRIMARY KEY CHECK(length(key_hash)=64),
  attempts integer NOT NULL CHECK(attempts>0),
  reset_at timestamptz NOT NULL
);
CREATE TABLE gaia_identity.registration_requests (
  key_hash text PRIMARY KEY CHECK(length(key_hash)=64),
  body_hash text NOT NULL CHECK(length(body_hash)=64),
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gaia_identity.security_events (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES gaia_identity.users(id),
  action text NOT NULL CHECK(action IN ('registered','login','login_failed','logout','refresh_replay','session_revoked','password_changed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
RESET ROLE;
GRANT SELECT,INSERT,UPDATE,DELETE ON gaia_identity.sessions,gaia_identity.refresh_tokens,gaia_identity.access_tokens,gaia_identity.rate_limits TO gaia_auth;
GRANT SELECT,INSERT ON gaia_identity.registration_requests,gaia_identity.security_events TO gaia_auth;
