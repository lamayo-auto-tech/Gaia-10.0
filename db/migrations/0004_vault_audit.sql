SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.integrations (
  workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
  id uuid NOT NULL,
  provider text NOT NULL CHECK(provider IN ('meta','google_ads','gemini','whatsapp','smtp')),
  label text NOT NULL CHECK(length(label) BETWEEN 1 AND 100),
  status text NOT NULL CHECK(status IN ('not_verified','disconnected')),
  credential_id uuid,
  version integer NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,id),
  UNIQUE(workspace_id,id,provider)
);
CREATE TABLE gaia_business.credentials (
  workspace_id uuid NOT NULL,
  id uuid NOT NULL,
  integration_id uuid NOT NULL,
  provider text NOT NULL,
  version integer NOT NULL CHECK(version>0),
  envelope jsonb NOT NULL,
  nonce text NOT NULL,
  key_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,id),
  UNIQUE(key_id,nonce),
  FOREIGN KEY(workspace_id,integration_id,provider) REFERENCES gaia_business.integrations(workspace_id,id,provider) DEFERRABLE INITIALLY DEFERRED
);
ALTER TABLE gaia_business.integrations ADD CONSTRAINT integration_credential FOREIGN KEY(workspace_id,credential_id) REFERENCES gaia_business.credentials(workspace_id,id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX integration_list ON gaia_business.integrations(workspace_id,created_at DESC,id);
CREATE TABLE gaia_business.audit_events (
  workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
  sequence bigint NOT NULL CHECK(sequence>0),
  id uuid NOT NULL,
  actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),
  action text NOT NULL CHECK(length(action) BETWEEN 1 AND 80),
  target_id uuid,
  metadata jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  previous_hash text NOT NULL CHECK(length(previous_hash)=64),
  event_hash text NOT NULL CHECK(length(event_hash)=64),
  PRIMARY KEY(workspace_id,sequence),
  UNIQUE(workspace_id,id)
);
CREATE TABLE gaia_business.http_idempotency (
  workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
  actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),
  operation text NOT NULL,
  key_hash text NOT NULL CHECK(length(key_hash)=64),
  body_hash text NOT NULL CHECK(length(body_hash)=64),
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,actor_id,operation,key_hash)
);
RESET ROLE;
ALTER TABLE gaia_business.integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.integrations FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.credentials FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.http_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.http_idempotency FORCE ROW LEVEL SECURITY;
CREATE POLICY integration_read ON gaia_business.integrations FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id));
CREATE POLICY integration_insert ON gaia_business.integrations FOR INSERT TO gaia_app WITH CHECK(gaia_business.member_allowed(workspace_id,true));
CREATE POLICY integration_update ON gaia_business.integrations FOR UPDATE TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true));
CREATE POLICY credential_access ON gaia_business.credentials TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true));
CREATE POLICY audit_read ON gaia_business.audit_events FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id,true));
CREATE POLICY audit_insert ON gaia_business.audit_events FOR INSERT TO gaia_app WITH CHECK(gaia_business.member_allowed(workspace_id) AND actor_id=gaia_business.actor_id());
CREATE POLICY idem_access ON gaia_business.http_idempotency TO gaia_app USING(gaia_business.member_allowed(workspace_id) AND actor_id=gaia_business.actor_id()) WITH CHECK(gaia_business.member_allowed(workspace_id) AND actor_id=gaia_business.actor_id());
CREATE FUNCTION gaia_business.audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'AUDIT_IMMUTABLE' USING ERRCODE='42501'; END $$;
REVOKE ALL ON FUNCTION gaia_business.audit_immutable() FROM PUBLIC;
CREATE TRIGGER immutable_audit BEFORE UPDATE OR DELETE ON gaia_business.audit_events FOR EACH ROW EXECUTE FUNCTION gaia_business.audit_immutable();
GRANT SELECT,INSERT,UPDATE ON gaia_business.integrations TO gaia_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON gaia_business.credentials TO gaia_app;
GRANT SELECT,INSERT ON gaia_business.audit_events,gaia_business.http_idempotency TO gaia_app;

CREATE FUNCTION gaia_business.audit_head(target uuid) RETURNS TABLE(sequence bigint,event_hash text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NOT gaia_business.member_allowed(target) THEN RAISE EXCEPTION 'NOT_FOUND' USING ERRCODE='42501'; END IF;
  PERFORM 1 FROM gaia_business.workspaces WHERE id=target FOR UPDATE;
  RETURN QUERY SELECT e.sequence,e.event_hash FROM gaia_business.audit_events e WHERE e.workspace_id=target ORDER BY e.sequence DESC LIMIT 1;
END $$;
REVOKE ALL ON FUNCTION gaia_business.audit_head(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.audit_head(uuid) TO gaia_app;
