SET LOCAL ROLE gaia_owner;
ALTER TABLE gaia_business.integrations ADD COLUMN settings jsonb NOT NULL DEFAULT '{}';
ALTER TABLE gaia_business.integrations ADD COLUMN accounts jsonb NOT NULL DEFAULT '[]';
ALTER TABLE gaia_business.integrations ADD COLUMN checked_at timestamptz;
ALTER TABLE gaia_business.integrations ADD COLUMN check_code text;
ALTER TABLE gaia_business.integrations DROP CONSTRAINT integrations_status_check;
ALTER TABLE gaia_business.integrations ADD CHECK(status IN ('not_verified','disconnected','connected','attention','error'));
CREATE TABLE gaia_business.campaigns (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 objective text NOT NULL CHECK(objective IN ('awareness','traffic','leads','sales')),
 channel text NOT NULL CHECK(channel IN ('meta','google_ads','undecided')),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','archived')),
 budget_minor bigint NOT NULL CHECK(budget_minor BETWEEN 0 AND 100000000000),
 currency text NOT NULL CHECK(currency IN ('BRL','USD','EUR')),
 audience text NOT NULL CHECK(length(audience)<=4000),notes text NOT NULL CHECK(length(notes)<=10000),
 starts_on date,ends_on date,CHECK(ends_on IS NULL OR starts_on IS NULL OR ends_on>=starts_on),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_by uuid NOT NULL REFERENCES gaia_identity.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,id)
);
CREATE INDEX campaign_list ON gaia_business.campaigns(workspace_id,created_at DESC,id);
RESET ROLE;
ALTER TABLE gaia_business.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.campaigns FORCE ROW LEVEL SECURITY;
CREATE POLICY campaign_read ON gaia_business.campaigns FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id));
CREATE POLICY campaign_insert ON gaia_business.campaigns FOR INSERT TO gaia_app WITH CHECK(gaia_business.member_allowed(workspace_id,true) AND created_by=gaia_business.actor_id());
CREATE POLICY campaign_update ON gaia_business.campaigns FOR UPDATE TO gaia_app USING(gaia_business.member_allowed(workspace_id,true)) WITH CHECK(gaia_business.member_allowed(workspace_id,true));
GRANT SELECT,INSERT,UPDATE ON gaia_business.campaigns TO gaia_app;
SET LOCAL ROLE gaia_owner;
CREATE TABLE gaia_business.ai_calls (
 workspace_id uuid NOT NULL REFERENCES gaia_business.workspaces(id),id uuid NOT NULL,actor_id uuid NOT NULL REFERENCES gaia_identity.users(id),
 key_hash text NOT NULL,body_hash text NOT NULL,state text NOT NULL CHECK(state IN ('pending','complete','failed','unknown')),
 result jsonb,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,id),UNIQUE(workspace_id,actor_id,key_hash)
);
RESET ROLE;
ALTER TABLE gaia_business.ai_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.ai_calls FORCE ROW LEVEL SECURITY;
CREATE POLICY ai_access ON gaia_business.ai_calls TO gaia_app USING(gaia_business.member_allowed(workspace_id,true) AND actor_id=gaia_business.actor_id()) WITH CHECK(gaia_business.member_allowed(workspace_id,true) AND actor_id=gaia_business.actor_id());
GRANT SELECT,INSERT,UPDATE ON gaia_business.ai_calls TO gaia_app;
