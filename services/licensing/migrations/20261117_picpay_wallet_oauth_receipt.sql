-- One-shot production Wallet OAuth result only; no token/secret stored.
ALTER TABLE gaia_licensing.picpay_link_live_oauth_probe
  ADD COLUMN IF NOT EXISTS wallet_oauth_state text NOT NULL DEFAULT 'unchecked'
  CHECK(wallet_oauth_state IN ('unchecked','missing_credentials','confirmed','failed'));
