SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.policies (
 workspace_id uuid PRIMARY KEY REFERENCES gaia_business.workspaces(id),version integer NOT NULL DEFAULT 1 CHECK(version>0),
 kill_switch boolean NOT NULL DEFAULT true,autonomy text NOT NULL DEFAULT 'L1' CHECK(autonomy IN ('L0','L1','L2')),
 workspace_daily_cap_minor bigint NOT NULL DEFAULT 10000 CHECK(workspace_daily_cap_minor BETWEEN 0 AND 100000000000),
 campaign_daily_cap_minor bigint NOT NULL DEFAULT 10000 CHECK(campaign_daily_cap_minor BETWEEN 0 AND workspace_daily_cap_minor),
 time_zone text NOT NULL DEFAULT 'America/Sao_Paulo',
 currency text NOT NULL DEFAULT 'BRL' CHECK(currency IN ('BRL','USD','EUR')),
 max_budget_change_percent integer NOT NULL DEFAULT 20 CHECK(max_budget_change_percent BETWEEN 0 AND 20),
 cooldown_hours integer NOT NULL DEFAULT 24 CHECK(cooldown_hours BETWEEN 24 AND 168),minimum_impressions integer NOT NULL DEFAULT 1000 CHECK(minimum_impressions>=100),
 minimum_clicks integer NOT NULL DEFAULT 50 CHECK(minimum_clicks>=10),ai_daily_limit integer NOT NULL DEFAULT 20 CHECK(ai_daily_limit BETWEEN 1 AND 50),
 metrics_sync_enabled boolean NOT NULL DEFAULT false,automatic_ai_integration_id uuid,automatic_actions jsonb NOT NULL DEFAULT '["pause"]',sync_interval_minutes integer NOT NULL DEFAULT 60 CHECK(sync_interval_minutes BETWEEN 15 AND 1440),
 configured_by uuid REFERENCES gaia_identity.users(id),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE gaia_business.campaign_plans (
 workspace_id uuid NOT NULL,id uuid NOT NULL,campaign_id uuid NOT NULL,blueprint jsonb NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','review','publishing','paused','active','completed','failed','attention','archived')),
 automation_next_at timestamptz NOT NULL DEFAULT now(),origin text NOT NULL CHECK(origin IN ('manual','gemini')),created_by uuid NOT NULL REFERENCES gaia_identity.users(id),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,campaign_id),FOREIGN KEY(workspace_id,campaign_id) REFERENCES gaia_business.campaigns(workspace_id,id)
);
CREATE INDEX plans_list ON gaia_business.campaign_plans(workspace_id,created_at DESC,id);
CREATE TABLE gaia_business.media_assets (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL,name text NOT NULL,content_type text NOT NULL CHECK(content_type IN ('image/png','image/jpeg')),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 5242880),width integer NOT NULL CHECK(width BETWEEN 1 AND 8192),height integer NOT NULL CHECK(height BETWEEN 1 AND 8192),sha256 text NOT NULL CHECK(length(sha256)=64),
 created_by uuid NOT NULL REFERENCES gaia_identity.users(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,sha256)
);
CREATE TABLE gaia_business.platform_resources (
 workspace_id uuid NOT NULL,integration_id uuid NOT NULL,account_id text NOT NULL,kind text NOT NULL CHECK(kind IN ('account','page','pixel','location','audience')),id text NOT NULL,
 data jsonb NOT NULL,credential_version integer NOT NULL,query_hash text NOT NULL,checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,integration_id,account_id,kind,id),FOREIGN KEY(workspace_id,integration_id) REFERENCES gaia_business.integrations(workspace_id,id)
);
CREATE INDEX resource_check ON gaia_business.platform_resources(workspace_id,integration_id,account_id,kind,checked_at);
CREATE TABLE gaia_business.approvals (
 workspace_id uuid NOT NULL, id uuid NOT NULL,plan_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id),
 operation text NOT NULL CHECK(operation IN ('publish','pause','resume','change_budget','sync_metrics')),plan_version integer NOT NULL,policy_version integer NOT NULL,
 body_hash text NOT NULL CHECK(length(body_hash)=64),confirmation_hash text NOT NULL CHECK(length(confirmation_hash)=64),payload jsonb NOT NULL,
 expires_at timestamptz NOT NULL,consumed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id)
);
CREATE TABLE gaia_business.marketing_jobs (
 workspace_id uuid NOT NULL,id uuid NOT NULL,plan_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid REFERENCES gaia_identity.sessions(id),
 approval_id uuid,operation text NOT NULL CHECK(operation IN ('publish','pause','resume','change_budget','sync_metrics','decision')),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','failed','uncertain','cancelled')),
 payload jsonb NOT NULL,code text,attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),available_at timestamptz NOT NULL DEFAULT now(),lease_token uuid,lease_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,approval_id),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),FOREIGN KEY(workspace_id,approval_id) REFERENCES gaia_business.approvals(workspace_id,id)
);
CREATE INDEX marketing_queue ON gaia_business.marketing_jobs(state,available_at,created_at) WHERE state IN ('queued','running');
CREATE INDEX marketing_workspace_jobs ON gaia_business.marketing_jobs(workspace_id,created_at DESC,id);
CREATE TABLE gaia_business.marketing_steps (
 workspace_id uuid NOT NULL,job_id uuid NOT NULL,key text NOT NULL,label text NOT NULL,state text NOT NULL CHECK(state IN ('pending','sending','complete','failed','uncertain')),
 request_hash text NOT NULL,external_id text,code text,updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,job_id,key),
 FOREIGN KEY(workspace_id,job_id) REFERENCES gaia_business.marketing_jobs(workspace_id,id)
);
CREATE TABLE gaia_business.remote_entities (
 workspace_id uuid NOT NULL,plan_id uuid NOT NULL,provider text NOT NULL CHECK(provider IN ('meta','google_ads')),entity_key text NOT NULL,external_id text NOT NULL,
 integration_id uuid NOT NULL,account_id text NOT NULL,credential_version integer NOT NULL,details jsonb NOT NULL DEFAULT '{}',created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,plan_id,provider,entity_key),FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),FOREIGN KEY(workspace_id,integration_id) REFERENCES gaia_business.integrations(workspace_id,id)
);
CREATE TABLE gaia_business.remote_campaigns (
 workspace_id uuid NOT NULL,plan_id uuid NOT NULL,provider text NOT NULL CHECK(provider IN ('meta','google_ads')),integration_id uuid NOT NULL,account_id text NOT NULL,external_id text NOT NULL,
 state text NOT NULL CHECK(state IN ('paused','active','completed','unknown')),daily_budget_minor bigint NOT NULL CHECK(daily_budget_minor>=0),currency text NOT NULL CHECK(currency IN ('BRL','USD','EUR')),
 targets jsonb NOT NULL,credential_version integer NOT NULL,last_checked_at timestamptz,last_budget_changed_at timestamptz,last_metric_sync_at timestamptz,
 PRIMARY KEY(workspace_id,plan_id,provider),FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),FOREIGN KEY(workspace_id,integration_id) REFERENCES gaia_business.integrations(workspace_id,id)
);
CREATE TABLE gaia_business.metrics_daily (
 workspace_id uuid NOT NULL,plan_id uuid NOT NULL,provider text NOT NULL,day date NOT NULL,impressions bigint NOT NULL CHECK(impressions>=0),clicks bigint NOT NULL CHECK(clicks>=0),
 cost_micros numeric(30,0) NOT NULL CHECK(cost_micros>=0),conversions numeric(30,6),revenue_micros numeric(30,0),reach bigint,frequency numeric(30,6),
 collected_at timestamptz NOT NULL DEFAULT now(),source_hash text NOT NULL CHECK(length(source_hash)=64),
 PRIMARY KEY(workspace_id,plan_id,provider,day),FOREIGN KEY(workspace_id,plan_id,provider) REFERENCES gaia_business.remote_campaigns(workspace_id,plan_id,provider)
);
CREATE INDEX metrics_range ON gaia_business.metrics_daily(workspace_id,day,plan_id);
CREATE TABLE gaia_business.decisions (
 workspace_id uuid NOT NULL,id uuid NOT NULL,plan_id uuid NOT NULL,version integer NOT NULL DEFAULT 1,action text NOT NULL CHECK(action IN ('pause','resume','change_budget','no_action')),daily_budget_minor bigint,
 reason text NOT NULL,confidence numeric(5,4) NOT NULL CHECK(confidence BETWEEN 0 AND 1),state text NOT NULL CHECK(state IN ('proposed','blocked','approved','rejected','executed','expired')),
 policy_reasons jsonb NOT NULL,model text NOT NULL,prompt_version text NOT NULL,snapshot jsonb NOT NULL,raw_output jsonb NOT NULL,
 created_by uuid NOT NULL REFERENCES gaia_identity.users(id),job_id uuid,created_at timestamptz NOT NULL DEFAULT now(),expires_at timestamptz NOT NULL,
 PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),FOREIGN KEY(workspace_id,job_id) REFERENCES gaia_business.marketing_jobs(workspace_id,id)
);
RESET ROLE;
DO $$ DECLARE relation text; BEGIN
 FOREACH relation IN ARRAY ARRAY['policies','campaign_plans','media_assets','platform_resources','approvals','marketing_jobs','marketing_steps','remote_entities','remote_campaigns','metrics_daily','decisions'] LOOP
 EXECUTE format('ALTER TABLE gaia_business.%I ENABLE ROW LEVEL SECURITY',relation);
 EXECUTE format('ALTER TABLE gaia_business.%I FORCE ROW LEVEL SECURITY',relation);
 EXECUTE format('CREATE POLICY tenant_read ON gaia_business.%I FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id))',relation);
 EXECUTE format('CREATE POLICY tenant_write ON gaia_business.%I FOR ALL TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true))',relation);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON gaia_business.%I TO gaia_app',relation);
 END LOOP;
END $$;
DROP POLICY tenant_write ON gaia_business.policies;
CREATE POLICY policy_owner ON gaia_business.policies FOR ALL TO gaia_app USING(gaia_business.member_allowed(workspace_id) AND gaia_business.member_role(workspace_id)='owner') WITH CHECK(gaia_business.member_allowed(workspace_id) AND gaia_business.member_role(workspace_id)='owner');
CREATE FUNCTION gaia_business.ensure_policy(target uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN IF NOT gaia_business.member_allowed(target) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 INSERT INTO gaia_business.policies(workspace_id) VALUES(target) ON CONFLICT DO NOTHING; END $$;
CREATE FUNCTION gaia_business.can_manage_global() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT EXISTS(SELECT 1 FROM gaia_identity.installation WHERE owner_user_id=gaia_business.actor_id()); $$;
CREATE FUNCTION gaia_business.set_global_switch(enabled boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN IF NOT gaia_business.can_manage_global() THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;UPDATE gaia_m0.installation_settings SET global_kill_switch=enabled,version=version+1 WHERE id=1;UPDATE gaia_business.policies SET version=version+1;END $$;
CREATE FUNCTION gaia_business.claim_marketing_jobs(batch_size integer) RETURNS SETOF gaia_business.marketing_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE gaia_business.marketing_jobs SET state=CASE WHEN operation IN ('sync_metrics','decision') AND attempts<3 THEN 'queued' ELSE 'uncertain' END,
 code=CASE WHEN operation IN ('sync_metrics','decision') AND attempts<3 THEN NULL ELSE 'REMOTE_OUTCOME_UNKNOWN' END,lease_token=NULL,lease_until=NULL,updated_at=now() WHERE state='running' AND lease_until<now();
 UPDATE gaia_business.campaign_plans p SET state='attention',updated_at=now() WHERE EXISTS(SELECT 1 FROM gaia_business.marketing_jobs j WHERE j.workspace_id=p.workspace_id AND j.plan_id=p.id AND j.state='uncertain') AND p.state='publishing';
 RETURN QUERY WITH next_jobs AS(SELECT workspace_id,id FROM gaia_business.marketing_jobs WHERE state='queued' AND available_at<=now() ORDER BY CASE WHEN operation='pause' THEN 0 ELSE 1 END,created_at,id FOR UPDATE SKIP LOCKED LIMIT least(greatest(batch_size,1),4))
 UPDATE gaia_business.marketing_jobs j SET state='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',updated_at=now() FROM next_jobs n WHERE j.workspace_id=n.workspace_id AND j.id=n.id RETURNING j.*;
END $$;
CREATE FUNCTION gaia_business.heartbeat_marketing_job(target_workspace uuid,target_job uuid,token uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN UPDATE gaia_business.marketing_jobs SET lease_until=now()+interval '2 minutes' WHERE workspace_id=target_workspace AND id=target_job AND lease_token=token AND state='running';RETURN FOUND;END $$;
REVOKE ALL ON FUNCTION gaia_business.ensure_policy(uuid),gaia_business.can_manage_global(),gaia_business.set_global_switch(boolean),gaia_business.claim_marketing_jobs(integer),gaia_business.heartbeat_marketing_job(uuid,uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.ensure_policy(uuid),gaia_business.can_manage_global(),gaia_business.set_global_switch(boolean) TO gaia_app;
GRANT USAGE ON SCHEMA gaia_business TO gaia_auth;
GRANT EXECUTE ON FUNCTION gaia_business.claim_marketing_jobs(integer),gaia_business.heartbeat_marketing_job(uuid,uuid,uuid) TO gaia_auth;
CREATE FUNCTION gaia_business.record_marketing_step(target_workspace uuid,target_job uuid,token uuid,step_key text,step_hash text,result_id text,entities jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE job gaia_business.marketing_jobs;entity jsonb;target jsonb;BEGIN
 SELECT * INTO job FROM gaia_business.marketing_jobs WHERE workspace_id=target_workspace AND id=target_job FOR UPDATE;
 IF NOT FOUND OR job.state<>'running' OR job.lease_token IS DISTINCT FROM token THEN RETURN false;END IF;
 IF length(result_id)>300 OR jsonb_array_length(entities)>1000 OR octet_length(entities::text)>1048576 THEN RETURN false;END IF;
 IF NOT EXISTS(SELECT 1 FROM gaia_business.marketing_steps WHERE workspace_id=target_workspace AND job_id=target_job AND key=step_key AND request_hash=step_hash AND state IN ('sending','complete')) THEN RETURN false;END IF;
 FOR entity IN SELECT value FROM jsonb_array_elements(entities) LOOP
  SELECT value INTO target FROM jsonb_array_elements(job.payload->'targets') WHERE value->>'provider'=entity->>'provider';
  IF target IS NULL OR length(entity->>'id') NOT BETWEEN 1 AND 300 OR length(entity->>'key') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'INVALID_ENTITY' USING ERRCODE='23514';END IF;
  INSERT INTO gaia_business.remote_entities(workspace_id,plan_id,provider,entity_key,external_id,integration_id,account_id,credential_version,details)
  VALUES(target_workspace,job.plan_id,entity->>'provider',entity->>'key',entity->>'id',(target->>'integrationId')::uuid,target->>'accountId',(target->>'credentialVersion')::integer,coalesce(entity->'details','{}'::jsonb)||jsonb_build_object('requestHash',step_hash))
  ON CONFLICT(workspace_id,plan_id,provider,entity_key) DO NOTHING;
  IF NOT EXISTS(SELECT 1 FROM gaia_business.remote_entities WHERE workspace_id=target_workspace AND plan_id=job.plan_id AND provider=entity->>'provider' AND entity_key=entity->>'key' AND external_id=entity->>'id') THEN RAISE EXCEPTION 'ENTITY_CONFLICT' USING ERRCODE='23514';END IF;
 END LOOP;
 UPDATE gaia_business.marketing_steps SET state='complete',external_id=result_id,code=NULL,updated_at=now() WHERE workspace_id=target_workspace AND job_id=target_job AND key=step_key;
 UPDATE gaia_business.marketing_jobs SET updated_at=now() WHERE workspace_id=target_workspace AND id=target_job;RETURN true;
END $$;
CREATE FUNCTION gaia_business.finish_marketing_job(target_workspace uuid,target_job uuid,token uuid,final_state text,failure_code text,retry_seconds integer DEFAULT 0) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target_plan uuid;target_operation text;BEGIN
 IF final_state NOT IN ('complete','failed','uncertain','cancelled','queued') OR failure_code IS NOT NULL AND failure_code!~'^[A-Z_]{1,100}$' THEN RETURN false;END IF;
 UPDATE gaia_business.marketing_jobs SET state=final_state,code=failure_code,lease_token=NULL,lease_until=NULL,available_at=now()+least(greatest(retry_seconds,0),3600)*interval '1 second',updated_at=now() WHERE workspace_id=target_workspace AND id=target_job AND lease_token=token AND state='running' RETURNING plan_id,operation INTO target_plan,target_operation;
 IF NOT FOUND THEN RETURN false;END IF;
 IF final_state IN ('failed','uncertain','cancelled') THEN UPDATE gaia_business.marketing_steps SET state=CASE WHEN final_state='uncertain' THEN 'uncertain' ELSE 'failed' END,code=failure_code,updated_at=now() WHERE workspace_id=target_workspace AND job_id=target_job AND state='sending';END IF;
 IF final_state IN ('failed','uncertain','cancelled') AND target_operation<>'sync_metrics' AND target_operation<>'decision' THEN
 UPDATE gaia_business.campaign_plans SET state=CASE WHEN EXISTS(SELECT 1 FROM gaia_business.remote_entities WHERE workspace_id=target_workspace AND plan_id=target_plan) THEN 'attention' ELSE 'failed' END,updated_at=now() WHERE workspace_id=target_workspace AND id=target_plan;
 END IF;RETURN true;
END $$;
REVOKE ALL ON FUNCTION gaia_business.record_marketing_step(uuid,uuid,uuid,text,text,text,jsonb),gaia_business.finish_marketing_job(uuid,uuid,uuid,text,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.record_marketing_step(uuid,uuid,uuid,text,text,text,jsonb),gaia_business.finish_marketing_job(uuid,uuid,uuid,text,text,integer) TO gaia_auth;
CREATE TABLE gaia_business.metric_sync_runs (
 workspace_id uuid NOT NULL,id uuid NOT NULL,plan_id uuid NOT NULL,provider text NOT NULL,from_day date NOT NULL,to_day date NOT NULL,rows integer NOT NULL CHECK(rows>=0),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id),FOREIGN KEY(workspace_id,plan_id,provider) REFERENCES gaia_business.remote_campaigns(workspace_id,plan_id,provider)
);
ALTER TABLE gaia_business.metric_sync_runs OWNER TO gaia_owner;
ALTER TABLE gaia_business.metric_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.metric_sync_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY sync_runs_read ON gaia_business.metric_sync_runs FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id));
CREATE POLICY sync_runs_write ON gaia_business.metric_sync_runs FOR INSERT TO gaia_app WITH CHECK(gaia_business.member_allowed(workspace_id,true));
GRANT SELECT,INSERT ON gaia_business.metric_sync_runs TO gaia_app;
CREATE FUNCTION gaia_business.marketing_job_sent(target_workspace uuid,target_job uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT EXISTS(SELECT 1 FROM gaia_business.marketing_steps WHERE workspace_id=target_workspace AND job_id=target_job AND state IN ('sending','complete','uncertain')); $$;
REVOKE ALL ON FUNCTION gaia_business.marketing_job_sent(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.marketing_job_sent(uuid,uuid) TO gaia_auth;

ALTER TABLE gaia_business.policies ADD CONSTRAINT automatic_ai_workspace FOREIGN KEY(workspace_id,automatic_ai_integration_id) REFERENCES gaia_business.integrations(workspace_id,id);
CREATE FUNCTION gaia_business.claim_automation() RETURNS TABLE(workspace_id uuid,plan_id uuid,owner_id uuid,integration_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE selected record;BEGIN
 SELECT p.workspace_id,p.id,q.configured_by,q.automatic_ai_integration_id,q.sync_interval_minutes INTO selected
 FROM gaia_business.campaign_plans p JOIN gaia_business.policies q ON q.workspace_id=p.workspace_id
 JOIN gaia_business.memberships m ON m.workspace_id=q.workspace_id AND m.user_id=q.configured_by AND m.role='owner'
 JOIN gaia_identity.users u ON u.id=m.user_id AND u.disabled_at IS NULL
 LEFT JOIN gaia_business.integrations i ON i.workspace_id=q.workspace_id AND i.id=q.automatic_ai_integration_id AND i.provider='gemini' AND i.status='connected'
 CROSS JOIN gaia_m0.installation_settings g
 WHERE g.id=1 AND (q.metrics_sync_enabled OR q.autonomy='L2' AND NOT g.global_kill_switch AND NOT q.kill_switch AND i.id IS NOT NULL) AND p.state IN ('active','paused') AND p.automation_next_at<=now()
 AND NOT EXISTS(SELECT 1 FROM gaia_business.marketing_jobs j WHERE j.workspace_id=p.workspace_id AND j.plan_id=p.id AND j.state IN ('queued','running','uncertain'))
 ORDER BY p.automation_next_at,p.id FOR UPDATE OF p SKIP LOCKED LIMIT 1;
 IF NOT FOUND THEN RETURN;END IF;
 UPDATE gaia_business.campaign_plans SET automation_next_at=now()+selected.sync_interval_minutes*interval '1 minute' WHERE id=selected.id AND campaign_plans.workspace_id=selected.workspace_id;
 RETURN QUERY SELECT selected.workspace_id,selected.id,selected.configured_by,selected.automatic_ai_integration_id;
END $$;
REVOKE ALL ON FUNCTION gaia_business.claim_automation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.claim_automation() TO gaia_auth;
CREATE FUNCTION gaia_business.record_safety_pause(target_workspace uuid,target_job uuid,token uuid,target_provider text,remote_id text,confirmed boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE target_plan uuid;BEGIN
 SELECT plan_id INTO target_plan FROM gaia_business.marketing_jobs WHERE workspace_id=target_workspace AND id=target_job AND lease_token=token AND state='running' AND operation IN ('resume','change_budget');
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM gaia_business.remote_entities WHERE workspace_id=target_workspace AND plan_id=target_plan AND provider=target_provider AND entity_key='campaign' AND external_id=remote_id) THEN RETURN false;END IF;
 UPDATE gaia_business.remote_campaigns SET state=CASE WHEN confirmed THEN 'paused' ELSE 'unknown' END,last_checked_at=CASE WHEN confirmed THEN now() ELSE last_checked_at END WHERE workspace_id=target_workspace AND plan_id=target_plan AND provider=target_provider AND external_id=remote_id;
 UPDATE gaia_business.campaign_plans SET state='attention',updated_at=now() WHERE workspace_id=target_workspace AND id=target_plan;RETURN true;
END $$;
REVOKE ALL ON FUNCTION gaia_business.record_safety_pause(uuid,uuid,uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION gaia_business.record_safety_pause(uuid,uuid,uuid,text,text,boolean) TO gaia_auth;

GRANT DELETE ON gaia_business.metrics_daily TO gaia_app;
