-- GAIA Wallet: 30-day prepaid access, not an automatic recurring charge.
-- All rights are derived only from authenticated PicPay status/detail reads.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_entitlements (
 tenant_id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL,
 plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
 source_reference_id text NOT NULL UNIQUE
    REFERENCES gaia_licensing.wallet_orders(reference_id),
 active_from timestamptz NOT NULL,
 active_until timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'active'
    CHECK(state IN ('active','suspended','expired')),
 last_provider_checked_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(active_until>active_from),
 FOREIGN KEY(buyer_id,tenant_id)
   REFERENCES gaia_licensing.account_memberships(user_id,tenant_id)
);
CREATE TABLE IF NOT EXISTS gaia_licensing.wallet_provider_status_observations (
 reference_id text NOT NULL REFERENCES gaia_licensing.wallet_orders(reference_id),
 provider_status text NOT NULL CHECK(provider_status IN
 ('created','expired','authorized','paid','refunded','chargeback','analysis')),
 paid_minor integer NOT NULL CHECK(paid_minor>=0),
 refunded_minor integer NOT NULL CHECK(refunded_minor>=0),
 observed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(reference_id,provider_status,paid_minor,refunded_minor),
 CHECK(refunded_minor<=paid_minor)
);
ALTER TABLE gaia_licensing.wallet_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.wallet_provider_status_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.wallet_entitlements,
 gaia_licensing.wallet_provider_status_observations
 FROM PUBLIC,anon,authenticated;
CREATE INDEX IF NOT EXISTS wallet_entitlements_expiry
 ON gaia_licensing.wallet_entitlements(active_until)
 WHERE state='active';
CREATE INDEX IF NOT EXISTS wallet_provider_status_recent
 ON gaia_licensing.wallet_provider_status_observations(reference_id,observed_at DESC);
COMMIT;
