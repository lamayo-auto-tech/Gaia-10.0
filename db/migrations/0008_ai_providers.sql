-- Add AI providers without modifying previously published migrations or user records.
ALTER TABLE gaia_business.integrations DROP CONSTRAINT integrations_provider_check;
ALTER TABLE gaia_business.integrations ADD CONSTRAINT integrations_provider_check CHECK(provider IN ('meta','google_ads','gemini','openai','anthropic','whatsapp','smtp'));
ALTER TABLE gaia_business.campaign_plans DROP CONSTRAINT campaign_plans_origin_check;
ALTER TABLE gaia_business.campaign_plans ADD CONSTRAINT campaign_plans_origin_check CHECK(origin IN ('manual','gemini','openai','anthropic'));
CREATE OR REPLACE FUNCTION gaia_business.claim_automation() RETURNS TABLE(workspace_id uuid,plan_id uuid,owner_id uuid,integration_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE selected record;BEGIN
 SELECT p.workspace_id,p.id,q.configured_by,q.automatic_ai_integration_id,q.sync_interval_minutes INTO selected
 FROM gaia_business.campaign_plans p JOIN gaia_business.policies q ON q.workspace_id=p.workspace_id
 JOIN gaia_business.memberships m ON m.workspace_id=q.workspace_id AND m.user_id=q.configured_by AND m.role='owner'
 JOIN gaia_identity.users u ON u.id=m.user_id AND u.disabled_at IS NULL
 LEFT JOIN gaia_business.integrations i ON i.workspace_id=q.workspace_id AND i.id=q.automatic_ai_integration_id AND i.provider IN ('gemini','openai','anthropic') AND i.status='connected'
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
