-- Async reports use the existing approval, job and immutable intent/receipt journal.
ALTER TABLE gaia_business.native_jobs ADD COLUMN available_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE gaia_business.native_jobs ADD COLUMN report_deadline_at timestamptz;
ALTER TABLE gaia_business.native_jobs ADD COLUMN report_polls integer NOT NULL DEFAULT 0 CHECK(report_polls BETWEEN 0 AND 2880);
ALTER TABLE gaia_business.native_jobs ADD COLUMN report_failures integer NOT NULL DEFAULT 0 CHECK(report_failures BETWEEN 0 AND 10);
DROP INDEX gaia_business.native_one_active;
CREATE UNIQUE INDEX native_one_active ON gaia_business.native_jobs(workspace_id,destination_id) WHERE state IN ('queued','running','uncertain') AND action<>'sync_metrics';
CREATE UNIQUE INDEX native_one_report ON gaia_business.native_jobs(workspace_id,destination_id) WHERE state IN ('queued','running','uncertain') AND action='sync_metrics';
CREATE INDEX native_report_schedule ON gaia_business.native_jobs(available_at,created_at) WHERE state='queued';
CREATE OR REPLACE FUNCTION gaia_business.claim_native_job() RETURNS SETOF gaia_business.native_jobs LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 -- Only a known report ticket permits recovery by reading. A report submission without
 -- its receipt remains uncertain, exactly like every other unknown write.
 UPDATE gaia_business.native_jobs j SET state='queued',code='REPORT_PENDING',lease_token=NULL,lease_until=NULL,available_at=clock_timestamp()+interval '30 seconds',updated_at=clock_timestamp()
 WHERE state='running' AND action='sync_metrics' AND lease_until<clock_timestamp()
 AND EXISTS(SELECT 1 FROM gaia_business.native_steps s WHERE s.workspace_id=j.workspace_id AND s.job_id=j.id AND s.state='confirmed' AND s.receipt->>'kind'='report')
 AND NOT EXISTS(SELECT 1 FROM gaia_business.native_steps s WHERE s.workspace_id=j.workspace_id AND s.job_id=j.id AND (s.state<>'confirmed' OR s.receipt->>'kind' IS DISTINCT FROM 'report'));
 UPDATE gaia_business.native_jobs SET state='uncertain',code='REMOTE_OUTCOME_UNKNOWN',lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE state='running' AND lease_until<clock_timestamp();
 UPDATE gaia_business.native_jobs j SET state='cancelled',code='SESSION_EXPIRED',updated_at=clock_timestamp() WHERE state='queued' AND NOT EXISTS(
 SELECT 1 FROM gaia_identity.sessions s JOIN gaia_business.memberships m ON m.user_id=s.user_id AND m.workspace_id=j.workspace_id WHERE s.id=j.session_id AND s.user_id=j.actor_id AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND m.role IN ('owner','admin'));
 RETURN QUERY WITH candidate AS(SELECT workspace_id,id FROM gaia_business.native_jobs WHERE state='queued' AND available_at<=clock_timestamp() ORDER BY (action='pause') DESC,created_at,id FOR UPDATE SKIP LOCKED LIMIT 1)
 UPDATE gaia_business.native_jobs j SET state='running',lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp() FROM candidate c WHERE j.workspace_id=c.workspace_id AND j.id=c.id RETURNING j.*;
END $$;
CREATE OR REPLACE FUNCTION gaia_business.finish_native_failure(w uuid,j uuid,token uuid,safe_code text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF safe_code NOT IN ('SESSION_EXPIRED','PERMISSION_MISSING','CONFLICT','POLICY_BLOCKED','ACCOUNT_LIMIT_REQUIRED','CAPABILITY_NOT_SUPPORTED','PROVIDER_UNAVAILABLE','PROVIDER_REJECTED','PROVIDER_CREDENTIAL_INVALID','PROVIDER_PERMISSION_MISSING','RESOURCE_NOT_VERIFIED','APPROVAL_EXPIRED','INVALID_INPUT') THEN safe_code:='REMOTE_OUTCOME_UNKNOWN';END IF;
 UPDATE gaia_business.native_jobs x SET state=CASE WHEN EXISTS(SELECT 1 FROM gaia_business.native_steps s WHERE s.workspace_id=w AND s.job_id=j AND (x.action<>'sync_metrics' OR s.state<>'confirmed' OR s.receipt IS NULL)) THEN 'uncertain' ELSE 'failed' END,
 code=safe_code,lease_token=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE x.workspace_id=w AND x.id=j AND x.state='running' AND x.lease_token=token AND x.lease_until>clock_timestamp();
END $$;
