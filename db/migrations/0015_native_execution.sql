SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.native_destinations (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL, integration_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('pinterest_ads','microsoft_ads','tiktok_ads','amazon_ads','linkedin_ads','snapchat_ads','spotify_ads')),
 realm text NOT NULL,account_id text NOT NULL,name text NOT NULL,currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),draft jsonb NOT NULL,publication jsonb,
 configuration text NOT NULL DEFAULT 'not_observed' CHECK(configuration IN ('not_observed','paused','active','completed','unknown')),
 nominal_minor bigint NOT NULL CHECK(nominal_minor>0),reserved_budget_minor bigint NOT NULL CHECK(reserved_budget_minor>=nominal_minor),
 observed_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,integration_id) REFERENCES gaia_business.integrations(workspace_id,id)
);
CREATE TABLE gaia_business.native_reviews (
 workspace_id uuid NOT NULL,id uuid NOT NULL,destination_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id),
 envelope jsonb NOT NULL,confirmation_hash text NOT NULL,expires_at timestamptz NOT NULL,consumed_at timestamptz,
 PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,destination_id) REFERENCES gaia_business.native_destinations(workspace_id,id)
);
CREATE TABLE gaia_business.native_jobs (
 workspace_id uuid NOT NULL,id uuid NOT NULL,destination_id uuid NOT NULL,review_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id),
 action text NOT NULL CHECK(action IN ('publish','pause','resume','change_budget','sync_metrics')),payload jsonb NOT NULL,
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','failed','uncertain','cancelled')),code text,
 reservation_minor bigint NOT NULL CHECK(reservation_minor>=0),lease_token uuid,lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,review_id),FOREIGN KEY(workspace_id,destination_id) REFERENCES gaia_business.native_destinations(workspace_id,id),FOREIGN KEY(workspace_id,review_id) REFERENCES gaia_business.native_reviews(workspace_id,id)
);
CREATE UNIQUE INDEX native_one_active ON gaia_business.native_jobs(workspace_id,destination_id) WHERE state IN ('queued','running','uncertain');
CREATE TABLE gaia_business.native_steps (
 workspace_id uuid NOT NULL,job_id uuid NOT NULL,key text NOT NULL,request_hash text NOT NULL,intent jsonb NOT NULL,
 state text NOT NULL CHECK(state IN ('sending','confirmed','uncertain')),receipt jsonb,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,job_id,key),FOREIGN KEY(workspace_id,job_id) REFERENCES gaia_business.native_jobs(workspace_id,id)
);
CREATE TABLE gaia_business.native_observations (
 workspace_id uuid NOT NULL,id uuid NOT NULL,job_id uuid NOT NULL,destination_id uuid NOT NULL,kind text NOT NULL CHECK(kind IN ('configuration','metrics','late_receipt')),
 provider text NOT NULL,account_id text NOT NULL,context jsonb NOT NULL,observation jsonb NOT NULL,collected_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,job_id) REFERENCES gaia_business.native_jobs(workspace_id,id),FOREIGN KEY(workspace_id,destination_id) REFERENCES gaia_business.native_destinations(workspace_id,id)
);
RESET ROLE;
DO $$ DECLARE relation text;BEGIN
 FOREACH relation IN ARRAY ARRAY['native_destinations','native_reviews','native_jobs','native_steps','native_observations'] LOOP
 EXECUTE format('ALTER TABLE gaia_business.%I ENABLE ROW LEVEL SECURITY',relation);
 EXECUTE format('ALTER TABLE gaia_business.%I FORCE ROW LEVEL SECURITY',relation);
 EXECUTE format('CREATE POLICY tenant_read ON gaia_business.%I FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id))',relation);
 EXECUTE format('CREATE POLICY tenant_write ON gaia_business.%I FOR ALL TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true))',relation);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON gaia_business.%I TO gaia_app',relation);
 END LOOP;
END $$;
CREATE VIEW gaia_business.native_exposure WITH(security_invoker=true) AS
 SELECT d.workspace_id,d.id AS plan_id,d.provider,d.account_id,d.currency,
 greatest(CASE WHEN d.configuration IN ('active','unknown') THEN d.reserved_budget_minor ELSE 0 END,
 coalesce((SELECT max(j.reservation_minor) FROM gaia_business.native_jobs j WHERE j.workspace_id=d.workspace_id AND j.destination_id=d.id AND j.state IN ('queued','running','uncertain')),0)) AS amount
 FROM gaia_business.native_destinations d;
GRANT SELECT ON gaia_business.native_exposure TO gaia_app;
CREATE FUNCTION gaia_business.claim_native_job() RETURNS SETOF gaia_business.native_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE gaia_business.native_jobs SET state='uncertain',code='REMOTE_OUTCOME_UNKNOWN',lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE state='running' AND lease_until<clock_timestamp();
 UPDATE gaia_business.native_jobs j SET state='cancelled',code='SESSION_EXPIRED',updated_at=clock_timestamp() WHERE state='queued' AND NOT EXISTS(
 SELECT 1 FROM gaia_identity.sessions s JOIN gaia_business.memberships m ON m.user_id=s.user_id AND m.workspace_id=j.workspace_id WHERE s.id=j.session_id AND s.user_id=j.actor_id AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.role IN ('owner','admin'));
 RETURN QUERY WITH candidate AS(SELECT workspace_id,id FROM gaia_business.native_jobs WHERE state='queued' ORDER BY (action='pause') DESC,created_at,id FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE gaia_business.native_jobs j SET state='running',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() FROM candidate c WHERE j.workspace_id=c.workspace_id AND j.id=c.id RETURNING j.*;
END $$;
CREATE FUNCTION gaia_business.finish_native_failure(w uuid,j uuid,token uuid,safe_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF safe_code NOT IN ('SESSION_EXPIRED','PERMISSION_MISSING','CONFLICT','POLICY_BLOCKED','ACCOUNT_LIMIT_REQUIRED','CAPABILITY_NOT_SUPPORTED','PROVIDER_UNAVAILABLE','PROVIDER_REJECTED','PROVIDER_CREDENTIAL_INVALID','PROVIDER_PERMISSION_MISSING','RESOURCE_NOT_VERIFIED','APPROVAL_EXPIRED','INVALID_INPUT') THEN safe_code:='REMOTE_OUTCOME_UNKNOWN';END IF;
 UPDATE gaia_business.native_jobs x SET state=CASE WHEN EXISTS(SELECT 1 FROM gaia_business.native_steps s WHERE s.workspace_id=w AND s.job_id=j) THEN 'uncertain' ELSE 'failed' END,
 code=safe_code,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE x.workspace_id=w AND x.id=j AND x.state='running' AND x.lease_token=token AND x.lease_until>clock_timestamp();
END $$;
REVOKE ALL ON FUNCTION gaia_business.claim_native_job(),gaia_business.finish_native_failure(uuid,uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.claim_native_job(),gaia_business.finish_native_failure(uuid,uuid,uuid,text) TO gaia_auth;
CREATE FUNCTION gaia_business.native_receipt(w uuid,j uuid,k text,h text,r jsonb,token uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target gaia_business.native_jobs; inserted boolean;
BEGIN
 SELECT * INTO target FROM gaia_business.native_jobs WHERE workspace_id=w AND id=j;
 IF NOT FOUND OR jsonb_typeof(r)<>'object' OR jsonb_typeof(r->'externalId')<>'string' OR length(r->>'externalId') NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'INVALID_RECEIPT';END IF;
 UPDATE gaia_business.native_steps SET receipt=r,state='confirmed',updated_at=clock_timestamp() WHERE workspace_id=w AND job_id=j AND key=k AND request_hash=h AND receipt IS NULL;
 inserted:=FOUND;
 IF NOT inserted THEN RAISE EXCEPTION 'RECEIPT_ALREADY_RECORDED'; END IF;
 IF target.state<>'running' OR target.lease_token IS DISTINCT FROM token OR target.lease_until<=clock_timestamp() THEN
 INSERT INTO gaia_business.native_observations(workspace_id,id,job_id,destination_id,kind,provider,account_id,context,observation)
 VALUES(w,gen_random_uuid(),j,target.destination_id,'late_receipt',target.payload->'draft'->>'provider',target.payload->'draft'->>'accountId',jsonb_build_object('requestHash',h,'key',k),r);
 END IF;
END $$;
REVOKE ALL ON FUNCTION gaia_business.native_receipt(uuid,uuid,text,text,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.native_receipt(uuid,uuid,text,text,jsonb,uuid) TO gaia_auth;
REVOKE UPDATE ON gaia_business.native_observations FROM gaia_app;
