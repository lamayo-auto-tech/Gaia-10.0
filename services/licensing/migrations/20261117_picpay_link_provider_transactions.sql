-- Auditable provider-authenticated transaction observations. No cardholder PII.
-- Do not use this table as license issuance authority.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.picpay_link_provider_observations(
  order_id uuid NOT NULL REFERENCES gaia_licensing.picpay_link_orders(id),
  transaction_id uuid NOT NULL,
  payment_link_id varchar(100) NOT NULL,
  status text NOT NULL CHECK(status IN (
    'DENIED','PAYED','AUTHORIZED','PENDING','CANCELLED',
    'PARTREFUNDED','REFUNDED')),
  amount_minor integer NOT NULL CHECK(amount_minor>=0),
  observed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(order_id,transaction_id,status,amount_minor)
);
CREATE INDEX IF NOT EXISTS picpay_link_provider_recent
  ON gaia_licensing.picpay_link_provider_observations(order_id,observed_at DESC);
ALTER TABLE gaia_licensing.picpay_link_provider_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.picpay_link_provider_observations
  FROM PUBLIC,anon,authenticated;
COMMIT;