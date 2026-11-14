import test from "node:test";
import assert from "node:assert/strict";
import { loadBillingConfig } from "../../server/src/bootstrap/billing.js";
const base = {
  GAIA_BILLING_MODE: "test",
  STRIPE_SECRET_KEY: "sk_test_fixture_safe_not_real",
  STRIPE_WEBHOOK_SECRET: "whsec_fixture_safe_not_real",
  STRIPE_ACCESS_PRICE_ID: "price_gaia7990",
  STRIPE_PORTAL_CONFIGURATION_ID: "bpc_gaiafixture",
  STRIPE_ACCESS_INTERVAL: "month",
  GAIA_ACCESS_INCLUDES_ADVERTISING: "true",
  GAIA_PUBLIC_ORIGIN: "https://gaia-fixture.cloudfront.net",
};
test("billing is opt-in, monthly7990 model is explicit, test/live secrets cannot be mixed and live requires separate approval", () => {
  assert.equal(loadBillingConfig({}), undefined);
  assert.equal(loadBillingConfig({ GAIA_BILLING_MODE: "disabled" }), undefined);
  const config = loadBillingConfig(base);
  assert.equal(config?.interval, "month");
  assert(config.accessIncludesAdvertising);
  assert.equal(config.entitlementFreshSeconds, 300);
  for (const change of [
    { GAIA_BILLING_MODE: "unknown" },
    { STRIPE_API_VERSION: "2020-01-01" },
    { STRIPE_SECRET_KEY: "sk_live_wrong_environment_key" },
    { STRIPE_WEBHOOK_SECRET: "missing" },
    { STRIPE_ACCESS_PRICE_ID: "7990" },
    { STRIPE_PORTAL_CONFIGURATION_ID: "portal_invalid" },
    { STRIPE_ACCESS_INTERVAL: undefined },
    { STRIPE_ACCESS_INTERVAL: "year" },
    { GAIA_ACCESS_INCLUDES_ADVERTISING: "false" },
    { GAIA_ACCESS_INCLUDES_ADVERTISING: undefined },
    { STRIPE_ENTITLEMENT_FRESH_SECONDS: "0" },
    { STRIPE_ENTITLEMENT_FRESH_SECONDS: "901" },
    { GAIA_PUBLIC_ORIGIN: "http://insecure.invalid" },
    {
      GAIA_BILLING_MODE: "live",
      STRIPE_SECRET_KEY: "sk_live_fixture_safe_not_real",
    },
  ])
    assert.throws(() => loadBillingConfig({ ...base, ...change }));
  assert.equal(
    loadBillingConfig({
      ...base,
      GAIA_BILLING_MODE: "live",
      STRIPE_SECRET_KEY: "sk_live_fixture_safe_not_real",
      GAIA_BILLING_LIVE_APPROVED: "true",
    })?.mode,
    "live"
  );
});
