-- GAIA licensing sandbox: protocol-only server-side device proof storage.
-- No public endpoints, key enrollment or automatic paid activation.
-- Trusted provisioning MUST validate Windows TPM/PCP attestation before
-- writing an enrolled key. Keys registered as software-only are NOT accepted.
BEGIN;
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
COMMIT;
