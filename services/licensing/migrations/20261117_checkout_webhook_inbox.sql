-- GAIA Checkout Recurrence: authenticated webhook inbox and provider-poll receipts.
-- Additive private staging migration; no automatic license activation.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.checkout_recurrence_webhook_inbox (
  event_fingerprint char(64) PRIMARY KEY
    CHECK(event_fingerprint ~ '^[0-9a-f]{64}$'),
  provider_charge_id uuid NOT NULL,
  merchant_charge_id uuid NOT NULL,
  event_kind text NOT NULL DEFAULT 'TransactionUpdateMessage'
    CHECK(event_kind='TransactionUpdateMessage'),
  charge_status_hint text NOT NULL CHECK(charge_status_hint ~ '^[A-Z_]{2,35}$'),
  amount_hint integer NOT NULL CHECK(amount_hint>=0),
  state text NOT NULL DEFAULT 'queued'
    CHECK(state IN ('queued','processing','reconciled','unmatched','needs_review')),
  received_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 100),
  last_checked_at timestamptz
);
CREATE INDEX IF NOT EXISTS checkout_recurrence_webhook_due
  ON gaia_licensing.checkout_recurrence_webhook_inbox (next_attempt_at)
  WHERE state IN ('queued','unmatched');
CREATE INDEX IF NOT EXISTS checkout_recurrence_webhook_charge
  ON gaia_licensing.checkout_recurrence_webhook_inbox (provider_charge_id,received_at DESC);
CREATE TABLE IF NOT EXISTS gaia_licensing.checkout_recurrence_charge_observations (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_subscription_id uuid NOT NULL
    REFERENCES gaia_licensing.checkout_recurrence_subscriptions(merchant_subscription_id),
  provider_subscription_id uuid NOT NULL,
  provider_charge_id uuid NOT NULL,
  provider_status text NOT NULL CHECK(length(provider_status) BETWEEN 2 AND 64),
  amount_minor integer NOT NULL CHECK(amount_minor>=0),
  charged_at timestamptz,
  observed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(merchant_subscription_id,provider_charge_id,provider_status,amount_minor)
);
CREATE INDEX IF NOT EXISTS checkout_recurrence_observations_subscription
  ON gaia_licensing.checkout_recurrence_charge_observations
  (merchant_subscription_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS checkout_recurrence_observations_charge
  ON gaia_licensing.checkout_recurrence_charge_observations(provider_charge_id);
ALTER TABLE gaia_licensing.checkout_recurrence_webhook_inbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.checkout_recurrence_charge_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.checkout_recurrence_webhook_inbox,
  gaia_licensing.checkout_recurrence_charge_observations
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.checkout_recurrence_charge_observations_id_seq
  FROM PUBLIC,anon,authenticated;
COMMIT;
