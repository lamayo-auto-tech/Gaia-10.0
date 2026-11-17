-- Production-capable PicPay Payment Link order intents.
-- Separate from Wallet and Recurrence. All production API writes are disabled
-- unless explicit operator configuration AND end-customer consent are present.
-- This table contains no card data, bearer tokens, CPF, name or provider PII.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.picpay_link_orders (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  idempotency_key uuid NOT NULL,
  order_number varchar(15) NOT NULL UNIQUE
    CHECK(order_number ~ '^[A-Z0-9]{8,15}$'),
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK(amount_minor IN (3990,7990,15990)),
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  payment_kind text NOT NULL DEFAULT 'one_time'
    CHECK(payment_kind='one_time'),
  state text NOT NULL DEFAULT 'creating'
    CHECK(state IN ('creating','pending','uncertain','paid_observed',
      'needs_review','cancelled','refunded','expired','settled')),
  payment_link_id varchar(100) UNIQUE,
  payment_url text,
  accepted_terms_version text NOT NULL
    CHECK(accepted_terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  accepted_privacy_version text NOT NULL
    CHECK(accepted_privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  create_attempted_at timestamptz NOT NULL DEFAULT now(),
  provider_created_at timestamptz,
  last_reconciled_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,buyer_id,idempotency_key),
  FOREIGN KEY (buyer_id,tenant_id)
    REFERENCES gaia_licensing.account_memberships(user_id,tenant_id),
  CHECK((state='pending' AND payment_url IS NOT NULL
      AND payment_link_id IS NOT NULL AND provider_created_at IS NOT NULL)
      OR state<>'pending'),
  CHECK(payment_url IS NULL
    OR payment_url ~ '^https://link[.]picpay[.]com/p/[A-Za-z0-9_-]{8,100}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS picpay_link_one_open_per_tenant
 ON gaia_licensing.picpay_link_orders(tenant_id)
 WHERE state IN ('creating','pending','uncertain','paid_observed','needs_review');
CREATE INDEX IF NOT EXISTS picpay_link_buyer_history
 ON gaia_licensing.picpay_link_orders(buyer_id,created_at DESC);
ALTER TABLE gaia_licensing.picpay_link_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.picpay_link_orders FROM PUBLIC,anon,authenticated;
COMMIT;
