-- Standalone sandbox review queue. Never persist card number, CVV, cardholder
-- name, evidence files or entire provider payloads in this table.
-- No automatic linking to Pix orders or license revocation is allowed.
CREATE TABLE IF NOT EXISTS gaia_licensing.chargeback_reviews (
  case_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_case_reference varchar(128) NOT NULL UNIQUE,
  linked_order_id uuid NULL REFERENCES gaia_licensing.orders(id),
  environment text NOT NULL DEFAULT 'sandbox' CHECK (environment = 'sandbox'),
  review_state text NOT NULL DEFAULT 'unmatched'
    CHECK (review_state IN ('unmatched', 'needs_review', 'linked', 'closed')),
  provider_verified_at timestamptz NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT linked_chargeback_requires_verification
    CHECK (review_state <> 'linked' OR (linked_order_id IS NOT NULL AND provider_verified_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS licensing_chargeback_reviews_order_idx
  ON gaia_licensing.chargeback_reviews(linked_order_id);
CREATE INDEX IF NOT EXISTS licensing_chargeback_reviews_state_idx
  ON gaia_licensing.chargeback_reviews(review_state, created_at);
ALTER TABLE gaia_licensing.chargeback_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.chargeback_reviews FROM PUBLIC, anon, authenticated;
