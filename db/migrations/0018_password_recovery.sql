-- GAIA desktop recovery. Additive only: no user, session or file is removed.
-- A 256-bit secret is presented once to an authenticated user and stored
-- only as a server-keyed HMAC. Re-entering an email alone cannot reset access.
SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_identity.password_recovery (
  user_id uuid PRIMARY KEY REFERENCES gaia_identity.users(id),
  code_hash text NOT NULL UNIQUE CHECK(length(code_hash)=64),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK(expires_at>issued_at),
  consumed_at timestamptz
);
CREATE INDEX password_recovery_due ON gaia_identity.password_recovery(expires_at)
 WHERE consumed_at IS NULL;
ALTER TABLE gaia_identity.security_events DROP CONSTRAINT security_events_action_check;
ALTER TABLE gaia_identity.security_events ADD CONSTRAINT security_events_action_check
 CHECK (action IN ('registered','login','login_failed','logout','refresh_replay',
   'session_revoked','password_changed','recovery_key_issued','password_recovered'));
RESET ROLE;
GRANT SELECT,INSERT,UPDATE ON gaia_identity.password_recovery TO gaia_auth;
