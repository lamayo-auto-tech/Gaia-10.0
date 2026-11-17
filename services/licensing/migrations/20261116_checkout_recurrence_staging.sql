-- GAIA PicPay Checkout Recurrence: private staging ledger, no public checkout.
-- Apply only to GAIA-Licensing-Sandbox. Never touch unrelated projects.
-- Records no PAN, CVV, one-time card token, customer documents or secrets.
BEGIN;
CREATE SCHEMA IF NOT EXISTS gaia_licensing;

CREATE TABLE IF NOT EXISTS gaia_licensing.checkout_recurrence_subscriptions (
  merchant_subscription_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  buyer_id uuid NOT NULL,
  plan_code text NOT NULL CHECK (plan_code IN ('starter','pro','studio')),
  provider_plan_id text NOT NULL CHECK (length(provider_plan_id) BETWEEN 8 AND 128),
  amount_minor integer NOT NULL CHECK (amount_minor > 0),
  currency text NOT NULL DEFAULT 'BRL' CHECK (currency='BRL'),
  total_billing_cycles integer NOT NULL CHECK (total_billing_cycles BETWEEN 1 AND 120),
  state text NOT NULL DEFAULT 'draft' CHECK(state IN (
    'draft','creating','uncertain','pending','active','past_due',
    'cancel_requested','cancelled','expired','needs_review','refunded','chargeback'
  )),
  provider_subscription_id uuid UNIQUE,
  terms_version text NOT NULL CHECK (terms_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  privacy_version text NOT NULL CHECK (privacy_version ~ '^gaia-[a-z0-9][a-z0-9.-]{7,79}$'),
  accepted_at timestamptz NOT NULL,
  create_attempted_at timestamptz,
  provider_confirmed_at timestamptz,
  last_reconciled_at timestamptz,
  last_paid_through timestamptz,
  next_billing_at timestamptz,
  cancel_requested_at timestamptz,
  cancel_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (buyer_id,tenant_id)
    REFERENCES gaia_licensing.account_memberships(user_id,tenant_id),
  CHECK (provider_confirmed_at IS NULL OR provider_subscription_id IS NOT NULL),
  CHECK (state NOT IN ('active','past_due','cancel_requested')
    OR provider_subscription_id IS NOT NULL),
  CHECK (last_paid_through IS NULL OR provider_confirmed_at IS NOT NULL)
);

-- A customer cannot hold two simultaneously billable or ambiguous intents.
CREATE UNIQUE INDEX IF NOT EXISTS checkout_recurrence_one_open_per_tenant
  ON gaia_licensing.checkout_recurrence_subscriptions (tenant_id)
  WHERE state IN ('draft','creating','uncertain','pending','active','past_due',
    'cancel_requested','needs_review');
CREATE INDEX IF NOT EXISTS checkout_recurrence_due_idx
  ON gaia_licensing.checkout_recurrence_subscriptions(next_billing_at)
  WHERE state IN ('active','past_due');
CREATE INDEX IF NOT EXISTS checkout_recurrence_tenant_history_idx
  ON gaia_licensing.checkout_recurrence_subscriptions(tenant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS checkout_recurrence_membership_fk_idx
  ON gaia_licensing.checkout_recurrence_subscriptions(buyer_id,tenant_id);

CREATE TABLE IF NOT EXISTS gaia_licensing.checkout_recurrence_events (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  merchant_subscription_id uuid NOT NULL
    REFERENCES gaia_licensing.checkout_recurrence_subscriptions(merchant_subscription_id),
  event_fingerprint char(64) NOT NULL CHECK(event_fingerprint ~ '^[a-f0-9]{64}$'),
  event_kind text NOT NULL CHECK(event_kind IN (
    'intent_registered','create_attempted','provider_response_uncertain',
    'subscription_observed','charge_observed','cancel_requested',
    'cancel_observed','reversal_observed','manual_review'
  )),
  observed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(merchant_subscription_id,event_fingerprint)
);
CREATE INDEX IF NOT EXISTS checkout_recurrence_events_by_subscription
  ON gaia_licensing.checkout_recurrence_events(merchant_subscription_id,observed_at DESC);

ALTER TABLE gaia_licensing.checkout_recurrence_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE gaia_licensing.checkout_recurrence_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.checkout_recurrence_subscriptions,
  gaia_licensing.checkout_recurrence_events FROM PUBLIC,anon,authenticated;
REVOKE ALL ON SEQUENCE gaia_licensing.checkout_recurrence_events_event_id_seq
  FROM PUBLIC,anon,authenticated;
COMMIT;
