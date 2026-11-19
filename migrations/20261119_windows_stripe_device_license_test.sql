-- Second staging-only GAIA Stripe migration: one-use device challenge and
-- encrypted-at-rest policy through the private database, no public API grants.
CREATE TABLE IF NOT EXISTS gaia_licensing.windows_stripe_device_challenges (
  challenge_id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES gaia_licensing.windows_stripe_subscription_orders(order_id),
  invoice_id text NOT NULL REFERENCES gaia_licensing.windows_stripe_paid_invoices(invoice_id),
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  device_id char(64) NOT NULL CHECK(device_id ~ '^[0-9a-f]{64}$'),
  nonce varchar(43) NOT NULL CHECK(nonce ~ '^[A-Za-z0-9_-]{43}$'),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(expires_at > created_at),
  CHECK(consumed_at IS NULL OR consumed_at <= expires_at)
);
CREATE INDEX IF NOT EXISTS windows_stripe_device_challenge_lookup
ON gaia_licensing.windows_stripe_device_challenges(order_id,invoice_id,device_id)
WHERE consumed_at IS NULL;
ALTER TABLE gaia_licensing.windows_stripe_device_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.windows_stripe_device_challenges FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gaia_licensing.windows_stripe_device_challenges TO service_role;
ALTER TABLE gaia_licensing.windows_stripe_signed_entitlements
  ADD COLUMN IF NOT EXISTS signed_license_token text
  CHECK (signed_license_token IS NULL OR (length(signed_license_token) BETWEEN 200 AND 8192));
