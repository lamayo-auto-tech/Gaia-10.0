-- GAIA licensing sandbox: supporting indexes for the private wallet FKs.
-- Applied and verified on 2026-11-16 in GAIA-Licensing-Sandbox
-- as Supabase migration gaia_wallet_foreign_key_indexes.
-- Idempotent replay for new installations. No payment activation or data writes.
-- Do not run against any Flower database.
BEGIN;

CREATE INDEX IF NOT EXISTS wallet_device_bindings_first_order_reference_idx
  ON gaia_licensing.wallet_device_bindings (first_order_reference);

CREATE INDEX IF NOT EXISTS wallet_device_challenges_reference_id_idx
  ON gaia_licensing.wallet_device_challenges (reference_id);

CREATE INDEX IF NOT EXISTS wallet_device_challenges_tenant_device_idx
  ON gaia_licensing.wallet_device_challenges (tenant_id, device_id);

COMMIT;
