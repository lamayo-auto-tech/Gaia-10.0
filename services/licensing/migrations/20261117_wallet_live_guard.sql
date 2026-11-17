-- New live Wallet payment-intent policy; existing accounts and receipts remain.
-- Operator may enable only after legal terms are published and accepted.
BEGIN;
ALTER TABLE gaia_licensing.wallet_orders
  ADD COLUMN IF NOT EXISTS idempotency_key uuid;
CREATE UNIQUE INDEX IF NOT EXISTS wallet_order_idempotency
 ON gaia_licensing.wallet_orders(buyer_id,idempotency_key)
 WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS wallet_live_one_open_order_per_tenant
 ON gaia_licensing.wallet_orders(tenant_id)
 WHERE status IN ('created','creating','pending','uncertain','needs_review');
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_live_payment_controls (
  id smallint PRIMARY KEY CHECK(id=1),
  charges_enabled boolean NOT NULL DEFAULT false,
  prices_approved boolean NOT NULL DEFAULT false,
  terms_version text CHECK(terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  privacy_version text CHECK(privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  terms_url text CHECK(terms_url ~ '^https://[^[:space:]]{8,600}$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT charges_enabled OR (prices_approved AND
    terms_version IS NOT NULL AND privacy_version IS NOT NULL
    AND terms_url IS NOT NULL))
);
INSERT INTO gaia_licensing.wallet_live_payment_controls(id)
 VALUES(1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE gaia_licensing.wallet_live_payment_controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.wallet_live_payment_controls FROM PUBLIC,anon,authenticated;
COMMIT;