-- GAIA Windows Stripe recurring subscriptions: isolated TEST-only durable ledger.
-- Apply only to GAIA-Licensing-Sandbox. No legacy PicPay tables modified.
-- Storage by private service; no direct access for anon/authenticated.
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_stripe_subscription_orders (
  order_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  plan_code text NOT NULL CHECK (plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK (amount_minor IN (3990,7990,15990)),
  currency text NOT NULL DEFAULT 'BRL' CHECK (currency='BRL'),
  environment text NOT NULL DEFAULT 'test' CHECK (environment='test'),
  price_id text CHECK (price_id IS NULL OR price_id ~ '^price_[A-Za-z0-9]{8,120}$'),
  idempotency_key uuid NOT NULL,
  checkout_session_id text UNIQUE,
  stripe_subscription_id text UNIQUE,
  stripe_customer_id text,
  state text NOT NULL DEFAULT 'reserved' CHECK (
    state IN ('reserved','creating','pending','active','past_due','canceled',
              'refunded','disputed','needs_review')),
  terms_version text NOT NULL CHECK (terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  privacy_version text NOT NULL CHECK (privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  accepted_at timestamptz NOT NULL,
  attempt_started_at timestamptz,
  paid_through timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,idempotency_key),
  UNIQUE(order_id,tenant_id,buyer_id,plan_code,amount_minor),
  FOREIGN KEY(buyer_id,tenant_id) REFERENCES gaia_licensing.account_memberships(user_id,tenant_id),
  CHECK ((plan_code='starter' AND amount_minor=3990)
     OR (plan_code='pro' AND amount_minor=7990)
     OR (plan_code='studio' AND amount_minor=15990)),
  CHECK (paid_through IS NULL OR paid_through>created_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS windows_stripe_one_pending_subscription
ON gaia_licensing.windows_stripe_subscription_orders(tenant_id)
WHERE state IN ('reserved','creating','pending','active','needs_review');

CREATE TABLE IF NOT EXISTS gaia_licensing.windows_stripe_webhook_inbox (
  event_id text PRIMARY KEY CHECK(event_id ~ '^evt_[A-Za-z0-9_]{5,}$'),
  event_kind text NOT NULL,
  object_id text NOT NULL,
  event_sha256 char(64) NOT NULL CHECK(event_sha256 ~ '^[0-9a-f]{64}$'),
  environment text NOT NULL DEFAULT 'test' CHECK(environment='test'),
  state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','processing','processed','ignored','needs_review')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 50),
  lease_until timestamptz,
  last_error_code text,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS windows_stripe_webhook_queue
ON gaia_licensing.windows_stripe_webhook_inbox(state,received_at)
WHERE state IN ('queued','processing','needs_review');

CREATE TABLE IF NOT EXISTS gaia_licensing.windows_stripe_paid_invoices (
  invoice_id text PRIMARY KEY CHECK(invoice_id ~ '^in_[A-Za-z0-9_]{5,}$'),
  order_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  plan_code text NOT NULL,
  amount_minor integer NOT NULL,
  payment_intent_id text NOT NULL UNIQUE,
  charge_id text NOT NULL UNIQUE,
  stripe_subscription_id text NOT NULL,
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  environment text NOT NULL DEFAULT 'test' CHECK(environment='test'),
  state text NOT NULL DEFAULT 'settled' CHECK(state IN ('settled','refunded','disputed','void')),
  paid_at timestamptz NOT NULL,
  paid_through timestamptz NOT NULL,
  last_reconciled_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(order_id,tenant_id,buyer_id,plan_code,amount_minor)
    REFERENCES gaia_licensing.windows_stripe_subscription_orders
    (order_id,tenant_id,buyer_id,plan_code,amount_minor),
  CHECK(paid_through>paid_at)
);
CREATE INDEX IF NOT EXISTS windows_stripe_paid_invoices_by_tenant
ON gaia_licensing.windows_stripe_paid_invoices(tenant_id,paid_through DESC);

CREATE TABLE IF NOT EXISTS gaia_licensing.windows_stripe_signed_entitlements (
  entitlement_id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES gaia_licensing.windows_stripe_subscription_orders(order_id),
  invoice_id text NOT NULL REFERENCES gaia_licensing.windows_stripe_paid_invoices(invoice_id),
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  device_id char(64) NOT NULL CHECK(device_id ~ '^[0-9a-f]{64}$'),
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  signed_license_sha256 char(64) NOT NULL CHECK(signed_license_sha256 ~ '^[0-9a-f]{64}$'),
  device_proof_verified_at timestamptz NOT NULL,
  active_from timestamptz NOT NULL,
  active_until timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','revoked','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(invoice_id,device_id),
  CHECK(active_until>active_from)
);
CREATE UNIQUE INDEX IF NOT EXISTS windows_stripe_one_active_device
ON gaia_licensing.windows_stripe_signed_entitlements(tenant_id)
WHERE state='active';

ALTER TABLE gaia_licensing.windows_stripe_subscription_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_stripe_webhook_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_stripe_paid_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_stripe_signed_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
  gaia_licensing.windows_stripe_subscription_orders,
  gaia_licensing.windows_stripe_webhook_inbox,
  gaia_licensing.windows_stripe_paid_invoices,
  gaia_licensing.windows_stripe_signed_entitlements
FROM PUBLIC, anon, authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE
  gaia_licensing.windows_stripe_subscription_orders,
  gaia_licensing.windows_stripe_webhook_inbox,
  gaia_licensing.windows_stripe_paid_invoices,
  gaia_licensing.windows_stripe_signed_entitlements
TO service_role;
