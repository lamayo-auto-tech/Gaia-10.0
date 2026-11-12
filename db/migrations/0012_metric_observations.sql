-- Complete, immutable observations; no backfill from context-free legacy facts.
SET LOCAL ROLE gaia_owner;
CREATE SEQUENCE gaia_business.metric_collection_sequence;
CREATE TABLE gaia_business.metric_observations (
 workspace_id uuid NOT NULL,id uuid NOT NULL,plan_id uuid NOT NULL,
 provider text NOT NULL CHECK(provider IN ('meta','google_ads')),
 account_id text NOT NULL CHECK(length(account_id) BETWEEN 1 AND 100),
 external_campaign_id text NOT NULL CHECK(length(external_campaign_id) BETWEEN 1 AND 300),
 integration_id uuid NOT NULL,credential_version integer NOT NULL CHECK(credential_version>0),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),time_zone text NOT NULL CHECK(length(time_zone) BETWEEN 1 AND 100),
 from_day date NOT NULL,to_day date NOT NULL CHECK(to_day>=from_day AND to_day-from_day<90),
 collection_started_at timestamptz NOT NULL,collected_at timestamptz NOT NULL CHECK(collected_at>=collection_started_at),
 collection_sequence bigint NOT NULL CHECK(collection_sequence>0),source_data_as_of timestamptz,
 complete boolean NOT NULL CHECK(complete),rows jsonb NOT NULL CHECK(jsonb_typeof(rows)='array' AND jsonb_array_length(rows)<=90),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,plan_id) REFERENCES gaia_business.campaign_plans(workspace_id,id),
 FOREIGN KEY(workspace_id,integration_id,provider) REFERENCES gaia_business.integrations(workspace_id,id,provider)
);
CREATE INDEX metric_observation_identity ON gaia_business.metric_observations(workspace_id,provider,account_id,external_campaign_id,collection_started_at DESC,collection_sequence DESC);
ALTER TABLE gaia_business.metric_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_business.metric_observations FORCE ROW LEVEL SECURITY;
CREATE POLICY metric_observations_read ON gaia_business.metric_observations FOR SELECT TO gaia_app USING(gaia_business.member_allowed(workspace_id));
CREATE POLICY metric_observations_insert ON gaia_business.metric_observations FOR INSERT TO gaia_app WITH CHECK(gaia_business.member_allowed(workspace_id,true));
GRANT SELECT,INSERT ON gaia_business.metric_observations TO gaia_app;
GRANT USAGE ON SEQUENCE gaia_business.metric_collection_sequence TO gaia_app;
RESET ROLE;
