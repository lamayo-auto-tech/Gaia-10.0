-- GAIA licensing only. Replay-safe migration for environments that
-- already have wallet_orders (CREATE TABLE IF NOT EXISTS does not add columns).
-- Approval of actual terms/privacy texts must happen before setting runtime
-- GAIA_APPROVED_TERMS_VERSION / GAIA_APPROVED_PRIVACY_VERSION.
BEGIN;
ALTER TABLE gaia_licensing.wallet_orders
  ADD COLUMN IF NOT EXISTS terms_version text,
  ADD COLUMN IF NOT EXISTS privacy_version text,
  ADD COLUMN IF NOT EXISTS accepted_policies_at timestamptz;
ALTER TABLE gaia_licensing.wallet_orders
  DROP CONSTRAINT IF EXISTS wallet_orders_terms_acceptance_consistency;
ALTER TABLE gaia_licensing.wallet_orders
  ADD CONSTRAINT wallet_orders_terms_acceptance_consistency CHECK (
    (terms_version IS NULL AND privacy_version IS NULL AND accepted_policies_at IS NULL)
    OR (
      terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'
      AND privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'
      AND accepted_policies_at IS NOT NULL
    )
  );
COMMIT;
