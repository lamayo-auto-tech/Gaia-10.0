-- Explicit owner-defined account limits. Existing workspaces fail closed for
-- new financial actions until limits are configured; no production cap invented.
SET LOCAL ROLE gaia_owner;
ALTER TABLE gaia_business.policies ADD COLUMN account_daily_caps jsonb NOT NULL DEFAULT '[]'::jsonb
 CHECK(jsonb_typeof(account_daily_caps)='array' AND jsonb_array_length(account_daily_caps)<=100);
RESET ROLE;
