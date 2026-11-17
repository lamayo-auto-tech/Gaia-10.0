-- GAIA Checkout Recurrence: independent provider GET charge receipt ledger.
-- Read-only reconciliation observations, NOT automatic license issuance.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.checkout_recurrence_charge_receipts (
  merchant_subscription_id uuid NOT NULL
    REFERENCES gaia_licensing.checkout_recurrence_subscriptions(merchant_subscription_id),
  provider_charge_id uuid NOT NULL UNIQUE,
  merchant_charge_id uuid NOT NULL UNIQUE,
  provider_status text NOT NULL CHECK(provider_status ~ '^[A-Z_]{2,35}$'),
  amount_minor integer NOT NULL CHECK(amount_minor>=0),
  original_amount_minor integer NOT NULL CHECK(original_amount_minor>=0),
  refunded_amount_minor integer NOT NULL CHECK(refunded_amount_minor>=0),
  paid_confirmed boolean NOT NULL DEFAULT false,
  entitlement_issued boolean NOT NULL DEFAULT false CHECK(entitlement_issued=false),
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (merchant_subscription_id,provider_charge_id),
  CHECK(refunded_amount_minor<=original_amount_minor)
);
CREATE INDEX IF NOT EXISTS checkout_receipt_subscription_status
 ON gaia_licensing.checkout_recurrence_charge_receipts
 (merchant_subscription_id,observed_at DESC);
ALTER TABLE gaia_licensing.checkout_recurrence_charge_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.checkout_recurrence_charge_receipts
 FROM PUBLIC,anon,authenticated;
COMMIT;
