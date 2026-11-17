-- PicPay Payment Link callback inbox. NEVER issue a license here.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.picpay_link_webhook_inbox (
  event_fingerprint char(64) PRIMARY KEY
    CHECK(event_fingerprint ~ '^[0-9a-f]{64}$'),
  order_id uuid NOT NULL
    REFERENCES gaia_licensing.picpay_link_orders(id),
  payment_link_id varchar(100) NOT NULL,
  transaction_id uuid NOT NULL,
  provider_event_type text NOT NULL
    CHECK(provider_event_type='TransactionPaymentMessage'),
  status_hint text NOT NULL
    CHECK(status_hint IN ('PAYED','REFUNDED','PARTREFUNDED')),
  amount_hint integer NOT NULL CHECK(amount_hint>0),
  state text NOT NULL DEFAULT 'queued'
    CHECK(state IN ('queued','processing','verified','needs_review','unmatched')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 100),
  received_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz,
  UNIQUE(order_id,transaction_id,status_hint,amount_hint)
);
CREATE INDEX IF NOT EXISTS picpay_link_webhooks_due
  ON gaia_licensing.picpay_link_webhook_inbox(received_at)
  WHERE state IN ('queued','needs_review');
ALTER TABLE gaia_licensing.picpay_link_webhook_inbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.picpay_link_webhook_inbox FROM PUBLIC,anon,authenticated;
COMMIT;
