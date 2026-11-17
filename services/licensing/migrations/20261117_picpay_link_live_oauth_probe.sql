-- One-shot backend-only PicPay Link OAuth health probe. No credential values,
-- tokens, charge requests or customer personal data are stored.
BEGIN;
CREATE TABLE IF NOT EXISTS gaia_licensing.picpay_link_live_oauth_probe (
  id smallint PRIMARY KEY CHECK(id=1),
  state text NOT NULL DEFAULT 'idle'
    CHECK(state IN ('idle','requested','running','confirmed',
       'missing_credentials','auth_rejected','failed')),
  requested_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO gaia_licensing.picpay_link_live_oauth_probe(id,state)
VALUES(1,'idle') ON CONFLICT (id) DO NOTHING;
ALTER TABLE gaia_licensing.picpay_link_live_oauth_probe ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON gaia_licensing.picpay_link_live_oauth_probe FROM PUBLIC,anon,authenticated;
COMMIT;