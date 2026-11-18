-- GAIA P0-C: additive Stripe/Pix Windows staging ledger.
-- This intentionally creates NO route, scheduled job, policy enabling checkout,
-- legacy PicPay migration, live payment or automatic Premium entitlement.
-- Apply only after reviewing a snapshot and rehearsing rollback.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_provider_orders (
  order_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  provider text NOT NULL CHECK(provider IN ('stripe','pix_cnpj')),
  environment text NOT NULL DEFAULT 'test' CHECK(environment='test'),
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK(
    (plan_code='starter' AND amount_minor=3990) OR
    (plan_code='pro' AND amount_minor=7990) OR
    (plan_code='studio' AND amount_minor=15990)
  ),
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  period_days smallint NOT NULL DEFAULT 30 CHECK(period_days=30),
  idempotency_key uuid NOT NULL,
  provider_reference text CHECK(length(provider_reference) BETWEEN 8 AND 255),
  checkout_url text CHECK(length(checkout_url) BETWEEN 10 AND 8192),
  status text NOT NULL DEFAULT 'created' CHECK(status IN
    ('created','creating','pending','uncertain','paid','expired',
     'refunded','chargeback','needs_review')),
  create_attempted_at timestamptz,
  settled_at timestamptz,
  last_reconciled_at timestamptz,
  terms_version text NOT NULL CHECK(terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  privacy_version text NOT NULL CHECK(privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  accepted_policies_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT windows_provider_buyer_membership FOREIGN KEY(buyer_id,tenant_id)
    REFERENCES gaia_licensing.account_memberships(user_id,tenant_id),
  CONSTRAINT windows_provider_buyer_order_unique UNIQUE(order_id,tenant_id,buyer_id),
  CONSTRAINT windows_provider_catalog_order_unique
    UNIQUE(order_id,tenant_id,buyer_id,provider,environment,plan_code,amount_minor),
  CONSTRAINT windows_provider_attempt_consistency CHECK(
    status NOT IN ('creating','pending','uncertain','paid','refunded','chargeback')
    OR create_attempted_at IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS windows_provider_order_idempotency
  ON gaia_licensing.windows_provider_orders
  (buyer_id,provider,environment,idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS windows_provider_remote_reference
  ON gaia_licensing.windows_provider_orders(provider,environment,provider_reference)
  WHERE provider_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS windows_provider_one_unresolved_tenant
  ON gaia_licensing.windows_provider_orders(tenant_id)
  WHERE status IN ('created','creating','pending','uncertain','needs_review');
CREATE INDEX IF NOT EXISTS windows_provider_buyer_history
  ON gaia_licensing.windows_provider_orders(buyer_id,created_at DESC);

-- Persist only authenticated webhook identifiers and routing hints.
-- Do not store untrusted raw events, personal data, tokens or card details.
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_provider_webhook_inbox (
  inbox_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  provider text NOT NULL CHECK(provider IN ('stripe','pix_cnpj')),
  environment text NOT NULL DEFAULT 'test' CHECK(environment='test'),
  event_id text NOT NULL CHECK(length(event_id) BETWEEN 8 AND 255),
  event_kind text NOT NULL CHECK(length(event_kind) BETWEEN 3 AND 128),
  order_id uuid REFERENCES gaia_licensing.windows_provider_orders(order_id),
  state text NOT NULL DEFAULT 'queued' CHECK(state IN
    ('queued','processing','retry','processed','unmatched','needs_review')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 20),
  received_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  processing_started_at timestamptz,
  processed_at timestamptz,
  UNIQUE(provider,environment,event_id),
  CHECK(state<>'processed' OR processed_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS windows_provider_inbox_due
  ON gaia_licensing.windows_provider_webhook_inbox(next_attempt_at,inbox_id)
  WHERE state IN ('queued','retry','unmatched');
CREATE INDEX IF NOT EXISTS windows_provider_inbox_lease
  ON gaia_licensing.windows_provider_webhook_inbox(processing_started_at,inbox_id)
  WHERE state='processing';

-- Written ONLY by an authenticated provider reconciliation service.
-- A row here is evidence for the separate license workflow, NOT a license.
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_provider_receipts (
  receipt_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  provider text NOT NULL CHECK(provider IN ('stripe','pix_cnpj')),
  environment text NOT NULL DEFAULT 'test' CHECK(environment='test'),
  provider_payment_id text NOT NULL CHECK(length(provider_payment_id) BETWEEN 5 AND 255),
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK(amount_minor>0),
  refunded_minor integer NOT NULL DEFAULT 0 CHECK(refunded_minor>=0 AND refunded_minor<=amount_minor),
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  state text NOT NULL CHECK(state IN ('settled','refunded','chargeback','needs_review')),
  settled_at timestamptz NOT NULL,
  verified_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT windows_provider_receipt_order
    FOREIGN KEY(order_id,tenant_id,buyer_id,provider,environment,plan_code,amount_minor)
    REFERENCES gaia_licensing.windows_provider_orders
      (order_id,tenant_id,buyer_id,provider,environment,plan_code,amount_minor),
  CONSTRAINT windows_provider_unique_payment UNIQUE(provider,environment,provider_payment_id),
  CONSTRAINT windows_provider_receipt_ownership UNIQUE(receipt_id,order_id,tenant_id,buyer_id,plan_code),
  CHECK(state<>'settled' OR refunded_minor=0)
);
CREATE INDEX IF NOT EXISTS windows_provider_receipts_recent
  ON gaia_licensing.windows_provider_receipts(verified_at DESC);

-- Deliberately empty until independently authenticated settlement, buyer and
-- device proof, terms and idempotency are checked within ONE DB transaction.
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_provider_entitlements (
  tenant_id uuid PRIMARY KEY,
  buyer_id uuid NOT NULL,
  source_order_id uuid NOT NULL UNIQUE,
  receipt_id bigint NOT NULL UNIQUE,
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  device_id char(64) NOT NULL CHECK(device_id ~ '^[a-f0-9]{64}
  active_from timestamptz NOT NULL,
  active_until timestamptz NOT NULL,
  state text NOT NULL CHECK(state IN ('active','suspended','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT windows_entitlement_source_receipt
    FOREIGN KEY(receipt_id,source_order_id,tenant_id,buyer_id,plan_code)
    REFERENCES gaia_licensing.windows_provider_receipts
      (receipt_id,order_id,tenant_id,buyer_id,plan_code),
  CHECK(active_until>active_from)
);
CREATE INDEX IF NOT EXISTS windows_entitlements_expiring
  ON gaia_licensing.windows_provider_entitlements(active_until)
  WHERE state='active';
ALTER TABLE gaia_licensing.windows_provider_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_webhook_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.windows_provider_orders,
  gaia_licensing.windows_provider_webhook_inbox,
  gaia_licensing.windows_provider_receipts,
  gaia_licensing.windows_provider_entitlements
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.windows_provider_webhook_inbox_inbox_id_seq,
  gaia_licensing.windows_provider_receipts_receipt_id_seq
  FROM PUBLIC,anon,authenticated;
COMMIT;
),
  active_from timestamptz NOT NULL,
  active_until timestamptz NOT NULL,
  state text NOT NULL CHECK(state IN ('active','suspended','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT windows_entitlement_source_receipt
    FOREIGN KEY(receipt_id,source_order_id,tenant_id,buyer_id)
    REFERENCES gaia_licensing.windows_provider_receipts
      (receipt_id,order_id,tenant_id,buyer_id),
  CHECK(active_until>active_from)
);
CREATE INDEX IF NOT EXISTS windows_entitlements_expiring
  ON gaia_licensing.windows_provider_entitlements(active_until)
  WHERE state='active';
ALTER TABLE gaia_licensing.windows_provider_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_webhook_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.windows_provider_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.windows_provider_orders,
  gaia_licensing.windows_provider_webhook_inbox,
  gaia_licensing.windows_provider_receipts,
  gaia_licensing.windows_provider_entitlements
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.windows_provider_webhook_inbox_inbox_id_seq,
  gaia_licensing.windows_provider_receipts_receipt_id_seq
  FROM PUBLIC,anon,authenticated;
COMMIT;
