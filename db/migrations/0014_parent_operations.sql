SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.ad_operation_reviews (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),session_id uuid NOT NULL REFERENCES gaia_identity.sessions(id),
 action text NOT NULL CHECK(action IN ('pause','resume','change_budget','sync_metrics')),
 selection_hash text NOT NULL CHECK(length(selection_hash)=64),confirmation_hash text NOT NULL CHECK(length(confirmation_hash)=64),envelope jsonb NOT NULL,
 expires_at timestamptz NOT NULL,consumed_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id)
);
CREATE TABLE gaia_business.ad_operations (
 workspace_id uuid NOT NULL,id uuid NOT NULL,review_id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),
 action text NOT NULL CHECK(action IN ('pause','resume','change_budget','sync_metrics')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,review_id),FOREIGN KEY(workspace_id,review_id) REFERENCES gaia_business.ad_operation_reviews(workspace_id,id)
);
CREATE TABLE gaia_business.ad_operation_children (
 workspace_id uuid NOT NULL,operation_id uuid NOT NULL,position integer NOT NULL CHECK(position BETWEEN 0 AND 19),plan_id uuid NOT NULL,
 plan_name text NOT NULL CHECK(length(plan_name) BETWEEN 1 AND 300),destination_ids uuid[] NOT NULL CHECK(cardinality(destination_ids) BETWEEN 1 AND 2),
 job_id uuid,code text,cancel_code text,
 PRIMARY KEY(workspace_id,operation_id,position),UNIQUE(workspace_id,operation_id,plan_id),
 CHECK((job_id IS NOT NULL AND code IS NULL) OR (job_id IS NULL AND code IS NOT NULL)),
 FOREIGN KEY(workspace_id,operation_id) REFERENCES gaia_business.ad_operations(workspace_id,id),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),
 FOREIGN KEY(workspace_id,job_id) REFERENCES gaia_business.marketing_jobs(workspace_id,id)
);
RESET ROLE;
DO $$ DECLARE relation text;BEGIN
 FOREACH relation IN ARRAY ARRAY['ad_operation_reviews','ad_operations','ad_operation_children'] LOOP
 EXECUTE format('ALTER TABLE gaia_business.%I ENABLE ROW LEVEL SECURITY',relation);
 EXECUTE format('ALTER TABLE gaia_business.%I FORCE ROW LEVEL SECURITY',relation);
 EXECUTE format('CREATE POLICY tenant_read ON gaia_business.%I FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id))',relation);
 EXECUTE format('CREATE POLICY tenant_write ON gaia_business.%I FOR ALL TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true))',relation);
 EXECUTE format('GRANT SELECT,INSERT,UPDATE ON gaia_business.%I TO gaia_app',relation);
 END LOOP;
END $$;
