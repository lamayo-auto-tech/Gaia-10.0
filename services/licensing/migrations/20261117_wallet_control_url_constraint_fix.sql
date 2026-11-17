-- Correct historical invalid Postgres regex repetition {8,600}.
-- Safe replacement: explicit HTTPS prefix and bounded URL length.
BEGIN;
ALTER TABLE gaia_licensing.wallet_live_payment_controls
 DROP CONSTRAINT wallet_live_payment_controls_terms_url_check;
ALTER TABLE gaia_licensing.wallet_live_payment_controls
 ADD CONSTRAINT wallet_live_payment_controls_terms_url_check
 CHECK(terms_url IS NULL OR (
   terms_url LIKE 'https://%'
   AND char_length(terms_url) BETWEEN 17 AND 600
   AND position(' ' in terms_url)=0
   AND position(chr(10) in terms_url)=0
 ));
COMMIT;