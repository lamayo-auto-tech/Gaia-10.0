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
    OR (terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}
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
COMMIT;

        AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}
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
COMMIT;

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
COMMIT;

        AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}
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
COMMIT;

        AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}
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
COMMIT;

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
COMMIT;

        AND accepted_policies_at IS NOT NULL)
  ),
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
COMMIT;

        AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}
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
COMMIT;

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
COMMIT;
