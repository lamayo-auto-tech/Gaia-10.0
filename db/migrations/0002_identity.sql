CREATE SCHEMA gaia_identity AUTHORIZATION gaia_owner;
CREATE SCHEMA gaia_business AUTHORIZATION gaia_owner;
REVOKE ALL ON SCHEMA gaia_identity, gaia_business FROM PUBLIC;
GRANT USAGE ON SCHEMA gaia_identity TO gaia_auth;
GRANT USAGE ON SCHEMA gaia_business TO gaia_app;

SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_identity.users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  password_hash text NOT NULL CHECK (password_hash LIKE '$argon2id$%'),
  disabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gaia_identity.installation (
  id smallint PRIMARY KEY CHECK (id = 1),
  bootstrap_hash text NOT NULL CHECK (length(bootstrap_hash) = 64),
  owner_user_id uuid REFERENCES gaia_identity.users(id),
  consumed_at timestamptz,
  CHECK ((owner_user_id IS NULL) = (consumed_at IS NULL))
);
CREATE TABLE gaia_business.workspaces (
  id uuid PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES gaia_identity.users(id),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gaia_business.memberships (
  workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
  user_id uuid NOT NULL REFERENCES gaia_identity.users(id),
  role text NOT NULL CHECK (role IN ('owner','admin','analyst')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id,user_id)
);
CREATE INDEX memberships_user ON gaia_business.memberships(user_id,workspace_id);
CREATE TABLE gaia_business.invitations (
  workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
  id uuid NOT NULL,
  email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254),
  role text NOT NULL CHECK (role IN ('owner','admin','analyst')),
  token_hash text NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  issued_by uuid NOT NULL REFERENCES gaia_identity.users(id),
  expires_at timestamptz NOT NULL,
  consumed_by uuid REFERENCES gaia_identity.users(id),
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(workspace_id,id),
  CHECK ((consumed_by IS NULL) = (consumed_at IS NULL))
);
RESET ROLE;

CREATE FUNCTION gaia_business.actor_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path=pg_catalog
AS $$ SELECT nullif(current_setting('gaia.user_id',true),'')::uuid $$;
CREATE FUNCTION gaia_business.tenant_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path=pg_catalog
AS $$ SELECT nullif(current_setting('gaia.workspace_id',true),'')::uuid $$;
CREATE FUNCTION gaia_business.member_role(target uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog
AS $$ SELECT role FROM gaia_business.memberships WHERE workspace_id=target AND user_id=gaia_business.actor_id() $$;
CREATE FUNCTION gaia_business.member_allowed(target uuid, write_access boolean DEFAULT false) RETURNS boolean
LANGUAGE sql STABLE SET search_path=pg_catalog
AS $$ SELECT target=gaia_business.tenant_id() AND CASE WHEN write_access THEN gaia_business.member_role(target) IN ('owner','admin') ELSE gaia_business.member_role(target) IS NOT NULL END $$;
REVOKE ALL ON FUNCTION gaia_business.actor_id(), gaia_business.tenant_id(), gaia_business.member_role(uuid), gaia_business.member_allowed(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.actor_id(), gaia_business.tenant_id(), gaia_business.member_role(uuid), gaia_business.member_allowed(uuid,boolean) TO gaia_app;

ALTER TABLE gaia_business.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.workspaces FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_read ON gaia_business.workspaces FOR SELECT TO gaia_app USING (
  gaia_business.member_role(id) IS NOT NULL AND (gaia_business.tenant_id() IS NULL OR id=gaia_business.tenant_id())
);
CREATE POLICY workspace_update ON gaia_business.workspaces FOR UPDATE TO gaia_app USING (gaia_business.member_allowed(id,true)) WITH CHECK (gaia_business.member_allowed(id,true));
CREATE POLICY member_read ON gaia_business.memberships FOR SELECT TO gaia_app USING (gaia_business.member_allowed(workspace_id));
CREATE POLICY member_update ON gaia_business.memberships FOR UPDATE TO gaia_app
  USING (gaia_business.member_allowed(workspace_id,true) AND (gaia_business.member_role(workspace_id)='owner' OR role='analyst'))
  WITH CHECK (gaia_business.member_allowed(workspace_id,true) AND (gaia_business.member_role(workspace_id)='owner' OR role='analyst'));
CREATE POLICY member_delete ON gaia_business.memberships FOR DELETE TO gaia_app USING (
  gaia_business.member_allowed(workspace_id,true) AND (gaia_business.member_role(workspace_id)='owner' OR role='analyst')
);
CREATE POLICY invite_read ON gaia_business.invitations FOR SELECT TO gaia_app USING (gaia_business.member_allowed(workspace_id,true));
CREATE POLICY invite_insert ON gaia_business.invitations FOR INSERT TO gaia_app WITH CHECK (
  gaia_business.member_allowed(workspace_id,true) AND issued_by=gaia_business.actor_id()
  AND (gaia_business.member_role(workspace_id)='owner' OR role='analyst')
);

CREATE FUNCTION gaia_business.guard_last_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.role='owner' AND (TG_OP='DELETE' OR NEW.role<>'owner') THEN
    PERFORM 1 FROM gaia_business.workspaces WHERE id=OLD.workspace_id FOR UPDATE;
    IF NOT EXISTS(SELECT 1 FROM gaia_business.memberships WHERE workspace_id=OLD.workspace_id AND user_id<>OLD.user_id AND role='owner') THEN
      RAISE EXCEPTION 'LAST_OWNER_REQUIRED' USING ERRCODE='23514';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER memberships_last_owner BEFORE UPDATE OR DELETE ON gaia_business.memberships FOR EACH ROW EXECUTE FUNCTION gaia_business.guard_last_owner();

CREATE FUNCTION gaia_business.create_workspace(target uuid, label text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid := gaia_business.actor_id();
BEGIN
  IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM gaia_identity.users WHERE id=actor AND disabled_at IS NULL) THEN RAISE EXCEPTION 'UNAUTHENTICATED' USING ERRCODE='42501'; END IF;
  IF (SELECT count(*) FROM gaia_business.memberships WHERE user_id=actor AND role='owner')>=20 THEN RAISE EXCEPTION 'WORKSPACE_LIMIT' USING ERRCODE='23514'; END IF;
  INSERT INTO gaia_business.workspaces(id,name,created_by) VALUES(target,label,actor);
  INSERT INTO gaia_business.memberships(workspace_id,user_id,role) VALUES(target,actor,'owner');
END $$;
CREATE FUNCTION gaia_business.accept_invitation(token text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE invite gaia_business.invitations%ROWTYPE; actor uuid:=gaia_business.actor_id(); actor_email text; issuer_role text;
BEGIN
  SELECT email INTO actor_email FROM gaia_identity.users WHERE id=actor AND disabled_at IS NULL;
  SELECT * INTO invite FROM gaia_business.invitations WHERE token_hash=token;
  IF invite.id IS NULL OR actor_email IS NULL THEN RAISE EXCEPTION 'INVITATION_INVALID' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM gaia_business.workspaces WHERE id=invite.workspace_id FOR UPDATE;
  SELECT * INTO invite FROM gaia_business.invitations WHERE token_hash=token FOR UPDATE;
  SELECT role INTO issuer_role FROM gaia_business.memberships WHERE workspace_id=invite.workspace_id AND user_id=invite.issued_by;
  IF invite.consumed_at IS NOT NULL OR invite.expires_at<=now() OR invite.email<>actor_email OR issuer_role NOT IN ('owner','admin') OR issuer_role IS NULL OR (issuer_role='admin' AND invite.role<>'analyst') THEN RAISE EXCEPTION 'INVITATION_INVALID' USING ERRCODE='23514'; END IF;
  INSERT INTO gaia_business.memberships(workspace_id,user_id,role) VALUES(invite.workspace_id,actor,invite.role);
  UPDATE gaia_business.invitations SET consumed_at=now(),consumed_by=actor WHERE workspace_id=invite.workspace_id AND id=invite.id;
  RETURN invite.workspace_id;
END $$;
CREATE FUNCTION gaia_business.member_profiles(target uuid)
RETURNS TABLE(user_id uuid,name text,email text,role text,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT u.id,u.name,u.email,m.role,m.created_at FROM gaia_business.memberships m JOIN gaia_identity.users u ON u.id=m.user_id
  WHERE m.workspace_id=target AND gaia_business.member_allowed(target)
$$;
REVOKE ALL ON FUNCTION gaia_business.guard_last_owner(),gaia_business.create_workspace(uuid,text),gaia_business.accept_invitation(text),gaia_business.member_profiles(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.create_workspace(uuid,text),gaia_business.accept_invitation(text),gaia_business.member_profiles(uuid) TO gaia_app;
GRANT SELECT,INSERT,UPDATE ON gaia_identity.users,gaia_identity.installation TO gaia_auth;
GRANT SELECT,UPDATE ON gaia_business.workspaces TO gaia_app;
GRANT SELECT,UPDATE,DELETE ON gaia_business.memberships TO gaia_app;
GRANT SELECT,INSERT ON gaia_business.invitations TO gaia_app;

CREATE FUNCTION gaia_business.lock_workspace(target uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF NOT gaia_business.member_allowed(target) THEN RETURN NULL; END IF;
  PERFORM 1 FROM gaia_business.workspaces WHERE id=target FOR UPDATE;
  RETURN gaia_business.member_role(target);
END $$;
REVOKE ALL ON FUNCTION gaia_business.lock_workspace(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.lock_workspace(uuid) TO gaia_app;
