-- Operational audit stores ONLY names of configured PicPay-related Edge
-- environment variables. Never store or print their values.
ALTER TABLE gaia_licensing.picpay_link_live_oauth_probe
  ADD COLUMN IF NOT EXISTS available_picpay_secret_names text[] NOT NULL DEFAULT '{}';
