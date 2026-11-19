import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const get=(name)=>readFileSync(new URL("../../"+name,import.meta.url),"utf8");

test("GAIA 1.6 Windows billing presents Stripe only, not the retired provider",()=>{
  const app=get("client/src/App.tsx");
  const plans=get("client/src/features/PlanBenefits.tsx");
  const stripe=get("client/src/features/StripeWindowsCheckout.tsx");
  const billing=get("client/src/features/Billing.tsx");
  for(const source of [app,plans,stripe,billing]){
    assert.doesNotMatch(source,/PicPay|PicPayPixInfo|GuestWalletCheckout/);
    assert.doesNotMatch(source,/app\.picpay\.com|link\.picpay\.com/);
  }
  assert.match(plans,/<StripeWindowsCheckout\s*\/>/);
  assert.match(plans,/href="#gaia-stripe-checkout"/);
  assert.match(stripe,/id="gaia-stripe-checkout"/);
  assert.match(stripe,/stripeWindowsRequest/);
  assert.doesNotMatch(stripe,/\/v1\/wallet\//);
});
test("Electron refuses legacy payment-provider URLs",()=>{
  const main=get("desktop/main.mjs");
  const checker=get("desktop/checkout-url.mjs");
  assert.match(main,/trustedStripeWindowsCheckoutUrl/);
  assert.doesNotMatch(main,/trustedPicPayCheckoutUrl/);
  assert.doesNotMatch(checker,/trustedPicPayCheckoutUrl/);
  assert.match(checker,/url\.hostname === "checkout\.stripe\.com"/);
});
test("build never injects old payment gateway, and Stripe TEST is gated",()=>{
  const build=get("desktop/build.mjs");
  assert.doesNotMatch(build,/gaia-wallet-live-gateway/);
  assert.doesNotMatch(build,/VITE_GAIA_COMMERCE_CHECKOUT_ENABLED:"true"/);
  assert.match(build,/GAIA_160_LEGACY_PAYMENT_PREVIEW_RETIRED/);
  assert.match(build,/VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED:"false"/);
});
test("official website never offers imaginary 1.6 payment or EXE",()=>{
  const download=get("website/baixar.html");
  assert.doesNotMatch(download,/PicPay/i);
  assert.match(download,/1\.6\.0/);
  assert.match(download,/1\.5\.0/);
});
