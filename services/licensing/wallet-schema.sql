-- GAIA Wallet E-commerce: canonical isolated licensing schema snapshot.
-- For dedicated GAIA licensing databases only. No Flower/other schemas.
-- Readable and replay-safe: apply through reviewed database migrations.
BEGIN;
CREATE SCHEMA IF NOT EXISTS gaia_licensing;

CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_orders (
  reference_id text PRIMARY KEY CHECK (length(reference_id) BETWEEN 1 AND 64 AND reference_id ~ '^[A-Za-z0-9_-]+$'),
  tenant_id uuid NOT NULL,
  buyer_id uuid,
  plan_code text NOT NULL CHECK (plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'BRL' CHECK (currency='BRL'),
  billing_period_start timestamptz NOT NULL,
  billing_period_end timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'created'
    CHECK(status IN ('created','creating','pending','uncertain','paid','refunded','chargeback','expired','needs_review')),
  terms_version text,
  privacy_version text,
  accepted_policies_at timestamptz,
  CONSTRAINT wallet_orders_terms_acceptance_consistency CHECK (
    (terms_version IS NULL AND privacy_version IS NULL AND accepted_policies_at IS NULL)
    OR (terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'
        AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'
        AND accepted_policies_at IS NOT NULL)
  ),
  provider_authorization_id text,
  provider_intent_created_at timestamptz,
  payment_url text,
  create_attempted_at timestamptz,
  paid_at timestamptz,
  binding_verified_at timestamptz,
  device_id char(64),
  reconciled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(billing_period_end>billing_period_start)
);

CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_callback_inbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference_id text NOT NULL REFERENCES gaia_licensing.wallet_orders(reference_id),
  authorization_id text NOT NULL CHECK(length(authorization_id) BETWEEN 1 AND 128),
  received_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processing_started_at timestamptz,
  processed_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 20),
  status text NOT NULL DEFAULT 'queued'
    CHECK(status IN ('queued','processing','retry','processed','needs_review')),
  UNIQUE(reference_id,authorization_id)
);

CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_device_bindings (
  tenant_id uuid PRIMARY KEY,
  device_id char(64) NOT NULL CHECK(device_id ~ '^[a-f0-9]{64}$'),
  first_order_reference text NOT NULL REFERENCES gaia_licensing.wallet_orders(reference_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gaia_licensing.account_memberships (
  user_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  role text NOT NULL CHECK(role IN ('owner','billing_admin','member')),
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','suspended','revoked')),
  provisioned_by text NOT NULL DEFAULT 'operator'
    CHECK(provisioned_by IN ('operator','self_signup','invitation')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,tenant_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS gaia_commerce_one_home_tenant_per_user
  ON gaia_licensing.account_memberships(user_id) WHERE provisioned_by='self_signup';
CREATE INDEX IF NOT EXISTS account_memberships_tenant_idx
  ON gaia_licensing.account_memberships(tenant_id,state);

CREATE UNIQUE INDEX IF NOT EXISTS wallet_orders_one_open_checkout_per_tenant
  ON gaia_licensing.wallet_orders(tenant_id)
  WHERE status IN ('created','creating','pending','uncertain','needs_review');
CREATE INDEX IF NOT EXISTS wallet_orders_active_paid_tenant
  ON gaia_licensing.wallet_orders(tenant_id,billing_period_end)
  WHERE status='paid' AND binding_verified_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS wallet_orders_buyer_idx
  ON gaia_licensing.wallet_orders(buyer_id,created_at);
CREATE INDEX IF NOT EXISTS wallet_orders_tenant_idx
  ON gaia_licensing.wallet_orders(tenant_id,created_at);
CREATE INDEX IF NOT EXISTS wallet_orders_reconciled_idx
  ON gaia_licensing.wallet_orders(reconciled_at)
  WHERE binding_verified_at IS NOT NULL AND status='paid';
CREATE INDEX IF NOT EXISTS wallet_callback_pending_idx
  ON gaia_licensing.wallet_callback_inbox(next_attempt_at,id)
  WHERE status IN ('queued','retry');
CREATE INDEX IF NOT EXISTS wallet_callback_processing_idx
  ON gaia_licensing.wallet_callback_inbox(processing_started_at,id)
  WHERE status='processing';

ALTER TABLE gaia_licensing.wallet_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.wallet_callback_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.wallet_device_bindings ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.account_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.wallet_orders,
  gaia_licensing.wallet_callback_inbox,
  gaia_licensing.wallet_device_bindings,
  gaia_licensing.account_memberships
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.wallet_callback_inbox_id_seq
  FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_device_keys (
  tenant_id uuid PRIMARY KEY,
  device_id char(64) NOT NULL CHECK(device_id ~ '^[a-f0-9]{64}$'),
  public_key_spki text NOT NULL CHECK(length(public_key_spki) BETWEEN 100 AND 2048),
  hardware_attestation_verified_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,device_id)
);
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_device_challenges (
  challenge_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  reference_id text NOT NULL REFERENCES gaia_licensing.wallet_orders(reference_id),
  device_id char(64) NOT NULL CHECK(device_id ~ '^[a-f0-9]{64}$'),
  nonce char(43) NOT NULL CHECK(nonce ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,device_id)
    REFERENCES gaia_licensing.wallet_device_keys(tenant_id,device_id),
  CHECK(expires_at>created_at)
);
CREATE INDEX IF NOT EXISTS wallet_device_challenges_expiry_idx
  ON gaia_licensing.wallet_device_challenges(expires_at)
  WHERE consumed_at IS NULL;
ALTER TABLE gaia_licensing.wallet_device_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.wallet_device_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.wallet_device_keys,
  gaia_licensing.wallet_device_challenges FROM PUBLIC,anon,authenticated;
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
