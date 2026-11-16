-- Transfer request bookkeeping ONLY. Does not move a license, issue a
-- paid token, enroll a key, or accept self-declared hardware attestation.
-- Operator review and AAL2/MFA verification require separate audited code.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_device_transfer_requests (
  request_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  requested_by uuid NOT NULL,
  from_device_id char(64) NOT NULL CHECK(from_device_id ~ '^[a-f0-9]{64}$'),
  to_device_id char(64) NOT NULL CHECK(to_device_id ~ '^[a-f0-9]{64}$'),
  reason_code text NOT NULL CHECK(reason_code IN ('new_computer','old_computer_lost','hardware_failure')),
  status text NOT NULL DEFAULT 'requested'
    CHECK(status IN ('requested','under_review','denied','cancelled','approved_for_attestation','completed')),
  step_up_verified_at timestamptz NOT NULL,
  reviewed_at timestamptz,
  reviewer_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(from_device_id<>to_device_id),
  CHECK((reviewed_at IS NULL AND reviewer_id IS NULL)
    OR (reviewed_at IS NOT NULL AND reviewer_id IS NOT NULL))
);
-- One active transfer at a time per tenant, even under concurrency.
CREATE UNIQUE INDEX IF NOT EXISTS wallet_transfer_one_active_request_per_tenant
  ON gaia_licensing.wallet_device_transfer_requests(tenant_id)
  WHERE status IN ('requested','under_review','approved_for_attestation');
CREATE INDEX IF NOT EXISTS wallet_transfer_tenant_history_idx
  ON gaia_licensing.wallet_device_transfer_requests(tenant_id,created_at DESC);

CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_device_transfer_audit (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id uuid NOT NULL REFERENCES gaia_licensing.wallet_device_transfer_requests(request_id),
  tenant_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  actor_type text NOT NULL CHECK(actor_type IN ('owner','operator')),
  action text NOT NULL CHECK(action IN ('requested','cancelled','reviewed','denied','approved_for_attestation','completed')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wallet_transfer_audit_request_idx
  ON gaia_licensing.wallet_device_transfer_audit(request_id,recorded_at);

ALTER TABLE gaia_licensing.wallet_device_transfer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.wallet_device_transfer_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.wallet_device_transfer_requests,
  gaia_licensing.wallet_device_transfer_audit FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.wallet_device_transfer_audit_event_id_seq
  FROM PUBLIC,anon,authenticated;
COMMIT;
