-- Dedicated GAIA licensing database, apply only after database approval.
BEGIN;
CREATE SCHEMA IF NOT EXISTS gaia_licensing;
CREATE TABLE IF NOT EXISTS gaia_licensing.orders (
  id uuid PRIMARY KEY,
  plan_code text NOT NULL CHECK(plan_code IN ('starter','pro','studio')),
  amount_minor integer NOT NULL CHECK(amount_minor>0),
  currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'),
  mode text NOT NULL DEFAULT 'sandbox' CHECK(mode='sandbox'),
  status text NOT NULL DEFAULT 'created' CHECK(status IN ('created','pending','uncertain','paid','revoked','expired','needs_review')),
  activation_hash char(64) NOT NULL UNIQUE,
  device_id char(64),
  pix_qr_code text,
  paid_at timestamptz,
  paid_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((paid_at IS NULL AND paid_until IS NULL) OR (paid_at IS NOT NULL AND paid_until IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS licensing_orders_status_idx ON gaia_licensing.orders(status,updated_at);
CREATE TABLE IF NOT EXISTS gaia_licensing.webhook_events (
  event_id uuid PRIMARY KEY,
  order_id uuid REFERENCES gaia_licensing.orders(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  reconciled_at timestamptz,
  status text NOT NULL DEFAULT 'received' CHECK(status IN ('received','handled','retry','ignored'))
);
REVOKE ALL ON SCHEMA gaia_licensing FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA gaia_licensing FROM PUBLIC;
COMMIT;
