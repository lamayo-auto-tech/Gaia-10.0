-- Display-only foundation. No remote writes, job recreation or budget changes.
SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.campaign_destinations (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), plan_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('meta','google_ads')), selected boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,plan_id,provider),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id)
);
CREATE INDEX destinations_plan ON gaia_business.campaign_destinations(workspace_id,plan_id) WHERE selected;
ALTER TABLE gaia_business.campaign_destinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.campaign_destinations FORCE ROW LEVEL SECURITY;
CREATE POLICY destination_read ON gaia_business.campaign_destinations FOR SELECT TO gaia_app
 USING(gaia_business.member_allowed(workspace_id));
GRANT SELECT ON gaia_business.campaign_destinations TO gaia_app;
RESET ROLE;
-- As with existing privileged migration functions, the owner is the migrator.
-- The function is callable only as a trigger; no caller-supplied workspace/IDs.
CREATE FUNCTION gaia_business.sync_campaign_destinations() RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE item jsonb; BEGIN
 UPDATE gaia_business.campaign_destinations AS d SET selected=false,updated_at=now()
 WHERE workspace_id=NEW.workspace_id AND plan_id=NEW.id AND selected
 AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.blueprint->'platforms') p WHERE p->>'provider'=d.provider);
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.blueprint->'platforms') LOOP
  INSERT INTO gaia_business.campaign_destinations(workspace_id,plan_id,provider)
  VALUES(NEW.workspace_id,NEW.id,item->>'provider')
  ON CONFLICT(workspace_id,plan_id,provider) DO UPDATE SET selected=true,updated_at=now() WHERE NOT campaign_destinations.selected;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION gaia_business.sync_campaign_destinations() FROM PUBLIC;
CREATE TRIGGER sync_campaign_destinations AFTER INSERT OR UPDATE OF blueprint ON gaia_business.campaign_plans
 FOR EACH ROW EXECUTE FUNCTION gaia_business.sync_campaign_destinations();
INSERT INTO gaia_business.campaign_destinations(workspace_id,plan_id,provider,created_at,updated_at)
 SELECT p.workspace_id,p.id,platform->>'provider',p.created_at,p.updated_at
 FROM gaia_business.campaign_plans p CROSS JOIN LATERAL jsonb_array_elements(p.blueprint->'platforms') platform;
