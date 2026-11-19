import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const api=read("server/src/http/app.ts");
const build=read("desktop/build.mjs");
const session=read("client/src/features/stripeWindowsSession.ts");

test("Windows GAIA CSP allows only pinned HTTPS origin and local API",()=>{
  assert.match(api,/const commerceConnectSource = web/);
  assert.match(api,/connect-src 'self'/);
  assert.doesNotMatch(api,/connect-src[^;\n]*https?:\/\/\*/);
  assert.doesNotMatch(api,/connect-src[^;\n]*\*\.supabase\.co/);
  assert.match(api,/object-src 'none'; frame-ancestors 'none'; base-uri 'self'/);
  assert.match(session,/auth\.protocol==="https:"/);
  assert.match(session,/api\.protocol==="https:"/);
});
test("GAIA 1.6 candidate never enables unverified Stripe or legacy charges",()=>{
  for(const rule of [
    /VITE_GAIA_COMMERCE_ENABLED:"false"/,
    /VITE_GAIA_COMMERCE_CHECKOUT_ENABLED:"false"/,
    /VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED:"false"/,
    /VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED:"false"/,
    /GAIA_160_LEGACY_PAYMENT_PREVIEW_RETIRED/
  ]) assert.match(build,rule);
  assert.doesNotMatch(build,/gaia-wallet-live-gateway/);
});
test("Stripe auth never stores tokens in web localStorage",()=>{
  assert.doesNotMatch(session,/localStorage|sessionStorage|PicPay/);
  assert.match(session,/gaiaGuestWallet/);
  assert.match(session,/\/auth\/v1\/token\?grant_type=refresh_token/);
  assert.match(session,/stripeWindowsTestConfigured/);
});
