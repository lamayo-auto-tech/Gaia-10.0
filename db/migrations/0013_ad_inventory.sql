SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.ad_accounts (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('meta','google_ads','pinterest_ads')),
 realm text NOT NULL CHECK(realm='global'),external_id text NOT NULL CHECK(length(external_id) BETWEEN 1 AND 100),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 300),currency text,time_zone text,context_checked_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,id,provider),UNIQUE(workspace_id,provider,realm,external_id)
);
CREATE TABLE gaia_business.ad_account_grants (
 workspace_id uuid NOT NULL,account_id uuid NOT NULL,integration_id uuid NOT NULL,provider text NOT NULL,
 credential_version integer NOT NULL CHECK(credential_version>0),checked_at timestamptz,
 PRIMARY KEY(workspace_id,account_id,integration_id),
 FOREIGN KEY(workspace_id,account_id,provider) REFERENCES gaia_business.ad_accounts(workspace_id,id,provider),
 FOREIGN KEY(workspace_id,integration_id,provider) REFERENCES gaia_business.integrations(workspace_id,id,provider)
);
CREATE TABLE gaia_business.ad_inventory_jobs (
 workspace_id uuid NOT NULL,id uuid NOT NULL,account_id uuid NOT NULL,integration_id uuid NOT NULL,provider text NOT NULL,
 credential_version integer NOT NULL CHECK(credential_version>0),actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','failed','limited')),
 code text,cursor text CHECK(length(cursor)<=4096),seen_cursors text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK(cardinality(seen_cursors)<=50),pages integer NOT NULL DEFAULT 0 CHECK(pages BETWEEN 0 AND 50),
 observed_count integer NOT NULL DEFAULT 0 CHECK(observed_count BETWEEN 0 AND 5000),
 recoveries integer NOT NULL DEFAULT 0 CHECK(recoveries BETWEEN 0 AND 3),
 lease_token uuid,lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),completed_at timestamptz,
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,id,account_id),
 FOREIGN KEY(workspace_id,account_id,provider) REFERENCES gaia_business.ad_accounts(workspace_id,id,provider),
 FOREIGN KEY(workspace_id,integration_id,provider) REFERENCES gaia_business.integrations(workspace_id,id,provider)
);
CREATE UNIQUE INDEX inventory_active_account ON gaia_business.ad_inventory_jobs(workspace_id,account_id) WHERE state IN ('queued','running');
CREATE INDEX inventory_claim ON gaia_business.ad_inventory_jobs(state,updated_at,id);
CREATE TABLE gaia_business.ad_campaign_inventory (
 workspace_id uuid NOT NULL,id uuid NOT NULL,account_id uuid NOT NULL,external_id text NOT NULL CHECK(length(external_id) BETWEEN 1 AND 300),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 300),configuration text NOT NULL CHECK(configuration IN ('active','paused','completed','removed','unknown')),
 native_status text NOT NULL CHECK(length(native_status)<=80),source_job_id uuid NOT NULL,
 first_observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),last_observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,account_id,external_id),
 FOREIGN KEY(workspace_id,account_id) REFERENCES gaia_business.ad_accounts(workspace_id,id),
 FOREIGN KEY(workspace_id,source_job_id,account_id) REFERENCES gaia_business.ad_inventory_jobs(workspace_id,id,account_id)
);
CREATE INDEX inventory_list ON gaia_business.ad_campaign_inventory(workspace_id,account_id,id);
RESET ROLE;
DO $$ DECLARE relation text;BEGIN
 FOREACH relation IN ARRAY ARRAY['ad_accounts','ad_account_grants','ad_inventory_jobs','ad_campaign_inventory'] LOOP
 EXECUTE format('ALTER TABLE gaia_business.%I ENABLE ROW LEVEL SECURITY',relation);
 EXECUTE format('ALTER TABLE gaia_business.%I FORCE ROW LEVEL SECURITY',relation);
 EXECUTE format('CREATE POLICY tenant_read ON gaia_business.%I FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id))',relation);
 EXECUTE format('CREATE POLICY tenant_write ON gaia_business.%I FOR ALL TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true))',relation);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON gaia_business.%I TO gaia_app',relation);
 END LOOP;
END $$;
CREATE FUNCTION gaia_business.claim_inventory_job() RETURNS SETOF gaia_business.ad_inventory_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE gaia_business.ad_inventory_jobs SET state=CASE WHEN recoveries<2 THEN 'queued' ELSE 'failed' END,
 code=CASE WHEN recoveries<2 THEN NULL ELSE 'DEPENDENCY_UNAVAILABLE' END,recoveries=recoveries+1,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp()
 WHERE state='running' AND lease_until<clock_timestamp();
 UPDATE gaia_business.ad_inventory_jobs j SET state='failed',code='SESSION_EXPIRED',lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp(),completed_at=clock_timestamp()
 WHERE j.state='queued' AND NOT EXISTS(SELECT 1 FROM gaia_identity.sessions s JOIN gaia_business.memberships m ON m.user_id=s.user_id AND m.workspace_id=j.workspace_id
 WHERE s.id=j.session_id AND s.user_id=j.actor_id AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.role IN ('owner','admin'));
 RETURN QUERY WITH candidate AS(SELECT workspace_id,id FROM gaia_business.ad_inventory_jobs WHERE state='queued' ORDER BY updated_at,id FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE gaia_business.ad_inventory_jobs j SET state='running',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp()
 FROM candidate c WHERE j.workspace_id=c.workspace_id AND j.id=c.id RETURNING j.*;
END $$;
CREATE FUNCTION gaia_business.fail_inventory_job(target_workspace uuid,target_job uuid,token uuid,safe_code text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF safe_code NOT IN ('SESSION_EXPIRED','PERMISSION_MISSING','CONFLICT','INTEGRATION_NOT_CONFIGURED','RESOURCE_NOT_VERIFIED','PROVIDER_UNAVAILABLE','PROVIDER_CREDENTIAL_INVALID','PROVIDER_PERMISSION_MISSING','RATE_LIMITED','CAPABILITY_NOT_SUPPORTED','DEPENDENCY_UNAVAILABLE') THEN safe_code:='PROVIDER_UNAVAILABLE';END IF;
 UPDATE gaia_business.ad_inventory_jobs SET state='failed',code=safe_code,completed_at=clock_timestamp(),updated_at=clock_timestamp(),lease_token=NULL,lease_until=NULL
 WHERE workspace_id=target_workspace AND id=target_job AND state='running' AND lease_token=token AND lease_until>clock_timestamp();RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION gaia_business.claim_inventory_job(),gaia_business.fail_inventory_job(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.claim_inventory_job(),gaia_business.fail_inventory_job(uuid,uuid,uuid,text) TO gaia_auth;
