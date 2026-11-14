-- Merchant secrets stay in the web process/Secrets Manager, never in a dump or installer.
SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.billing_installation (
 id smallint PRIMARY KEY CHECK(id=1), instance_id uuid NOT NULL DEFAULT gen_random_uuid(),
 mode text NOT NULL DEFAULT 'disabled' CHECK(mode IN ('disabled','unconfigured','test','live')),
 price_id text, includes_advertising boolean NOT NULL DEFAULT true,
 freshness_seconds integer NOT NULL DEFAULT 300 CHECK(freshness_seconds BETWEEN 60 AND 900),
 epoch uuid NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO gaia_business.billing_installation(id) VALUES(1);
CREATE TABLE gaia_business.billing_accounts (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),
 mode text NOT NULL CHECK(mode IN ('test','live')),
 customer_id text CHECK(customer_id ~ '^cus_[A-Za-z0-9]+$'),
 person_type text NOT NULL DEFAULT 'individual' CHECK(person_type IN ('individual','company')),
 customer_operation uuid, checkout_operation uuid,
 financial jsonb, snapshot_epoch uuid, verified_at timestamptz,
 needs_sync boolean NOT NULL DEFAULT true,
 generation bigint NOT NULL DEFAULT 0, attempts integer NOT NULL DEFAULT 0,
 next_sync_at timestamptz NOT NULL DEFAULT clock_timestamp(), lease_token uuid, lease_until timestamptz,
 last_error text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,mode), UNIQUE(mode,customer_id)
);
CREATE TABLE gaia_business.billing_operations (
 workspace_id uuid NOT NULL, mode text NOT NULL, id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),
 kind text NOT NULL CHECK(kind IN ('customer','checkout','portal')),
 request_key uuid NOT NULL, body_hash text NOT NULL CHECK(length(body_hash)=64),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','sending','confirmed','uncertain','expired')),
 stripe_id text, lease_token uuid, lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,mode,id), UNIQUE(workspace_id,mode,kind,request_key),
 FOREIGN KEY(workspace_id,mode) REFERENCES gaia_business.billing_accounts(workspace_id,mode)
);
CREATE TABLE gaia_business.billing_events (
 mode text NOT NULL CHECK(mode IN ('test','live')), id text NOT NULL CHECK(id ~ '^evt_[A-Za-z0-9]+$'),
 type text NOT NULL CHECK(length(type)<100), object_id text NOT NULL CHECK(length(object_id)<255),
 customer_hint text, fingerprint text NOT NULL CHECK(length(fingerprint)=64),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','done','unmatched')),
 attempts integer NOT NULL DEFAULT 0, next_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lease_token uuid, lease_until timestamptz, received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(mode,id)
);
CREATE INDEX billing_sync_due ON gaia_business.billing_accounts(next_sync_at) WHERE customer_id IS NOT NULL;
CREATE TABLE gaia_business.billing_audit (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id), id uuid NOT NULL PRIMARY KEY,
 mode text NOT NULL CHECK(mode IN ('test','live')), actor_id uuid REFERENCES gaia_identity.users(id),
 event text NOT NULL CHECK(event IN ('customer_bound','checkout_confirmed','portal_opened','profile_changed','access_reconciled','sync_failed')),
 reference_id text CHECK(length(reference_id)<=255), code text NOT NULL CHECK(code ~ '^[a-zA-Z_]{1,100}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE gaia_business.billing_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_audit FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_audit_system ON gaia_business.billing_audit TO gaia_auth USING(true) WITH CHECK(true);
CREATE FUNCTION gaia_business.billing_audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'AUDIT_IMMUTABLE' USING ERRCODE='42501'; END $$;
REVOKE ALL ON FUNCTION gaia_business.billing_audit_immutable() FROM PUBLIC;
CREATE TRIGGER immutable_billing_audit BEFORE UPDATE OR DELETE ON gaia_business.billing_audit FOR EACH ROW EXECUTE FUNCTION gaia_business.billing_audit_immutable();
GRANT SELECT,INSERT ON gaia_business.billing_audit TO gaia_auth;
CREATE INDEX billing_events_due ON gaia_business.billing_events(next_at) WHERE state='pending';
ALTER TABLE gaia_business.billing_installation ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_installation FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_operations FORCE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.billing_events FORCE ROW LEVEL SECURITY;
CREATE POLICY billing_installation_system ON gaia_business.billing_installation TO gaia_auth USING(true) WITH CHECK(true);
CREATE POLICY billing_accounts_system ON gaia_business.billing_accounts TO gaia_auth USING(true) WITH CHECK(true);
CREATE POLICY billing_operations_system ON gaia_business.billing_operations TO gaia_auth USING(true) WITH CHECK(true);
CREATE POLICY billing_events_system ON gaia_business.billing_events TO gaia_auth USING(true) WITH CHECK(true);
GRANT USAGE ON SCHEMA gaia_business TO gaia_auth;
GRANT SELECT,UPDATE ON gaia_business.billing_installation TO gaia_auth;
GRANT SELECT,INSERT,UPDATE ON gaia_business.billing_accounts,gaia_business.billing_operations,gaia_business.billing_events TO gaia_auth;
RESET ROLE;
GRANT EXECUTE ON FUNCTION gaia_business.actor_id(),gaia_business.tenant_id(),gaia_business.member_role(uuid),gaia_business.member_allowed(uuid,boolean),gaia_business.lock_workspace(uuid) TO gaia_auth;

-- gaia_app can only read a tenant-bound projection. It cannot mutate financial truth.
CREATE FUNCTION gaia_business.billing_projection(w uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('mode',i.mode,'configuredPriceId',i.price_id,'accessIncludesAdvertising',i.includes_advertising,
 'epoch',i.epoch,'snapshotEpoch',a.snapshot_epoch,'needsSync',coalesce(a.needs_sync,true),
 'verifiedAt',a.verified_at,'freshnessSeconds',i.freshness_seconds,'financial',a.financial,'hasCustomer',a.customer_id IS NOT NULL)
 FROM gaia_business.billing_installation i LEFT JOIN gaia_business.billing_accounts a ON a.workspace_id=w AND a.mode=i.mode
 WHERE i.id=1 AND gaia_business.member_allowed(w)
$$;
REVOKE ALL ON FUNCTION gaia_business.billing_projection(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.billing_projection(uuid) TO gaia_app,gaia_auth;

CREATE OR REPLACE FUNCTION gaia_business.finish_native_failure(w uuid,j uuid,token uuid,safe_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF safe_code NOT IN ('BILLING_ACCESS_REQUIRED','BILLING_SYNC_PENDING','BILLING_RECONCILIATION_REQUIRED','SESSION_EXPIRED','PERMISSION_MISSING','CONFLICT','POLICY_BLOCKED','ACCOUNT_LIMIT_REQUIRED','CAPABILITY_NOT_SUPPORTED','PROVIDER_UNAVAILABLE','PROVIDER_REJECTED','PROVIDER_CREDENTIAL_INVALID','PROVIDER_PERMISSION_MISSING','RESOURCE_NOT_VERIFIED','APPROVAL_EXPIRED','INVALID_INPUT') THEN safe_code:='REMOTE_OUTCOME_UNKNOWN';END IF;
 UPDATE gaia_business.native_jobs x SET state=CASE WHEN EXISTS(SELECT 1 FROM gaia_business.native_steps s WHERE s.workspace_id=w AND s.job_id=j AND (x.action<>'sync_metrics' OR s.state<>'confirmed' OR s.receipt IS NULL)) THEN 'uncertain' ELSE 'failed' END,
 code=safe_code,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE x.workspace_id=w AND x.id=j AND x.state='running' AND x.lease_token=token AND x.lease_until>clock_timestamp();
END $$;
