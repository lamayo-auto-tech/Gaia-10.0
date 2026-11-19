import test from "node:test";
import assert from "node:assert/strict";
import {trustedStripeWindowsCheckoutUrl} from "../../desktop/checkout-url.mjs";

test("GAIA 1.6 only opens hosted HTTPS Stripe checkout in the system browser",()=>{
  assert.equal(trustedStripeWindowsCheckoutUrl(
    "https://checkout.stripe.com/c/pay/cs_test_valid123#checkout"
  ),true);
});
test("GAIA 1.6 rejects legacy provider, open redirects, embedded login, and local files",()=>{
  const invalid=[
    "https://app.picpay.com/checkout/old-order",
    "https://link.picpay.com/123456",
    "https://checkout.stripe.com.evil.example/c/pay/id",
    "https://checkout.stripe.com/pay/id",
    "http://checkout.stripe.com/c/pay/id",
    "https://attacker@checkout.stripe.com/c/pay/id",
    "https://checkout.stripe.com:444/c/pay/id",
    "https://checkout.stripe.com/c/pay/id?next=https://evil.example",
    "https://checkout.stripe.com/c/pay/../redirect",
    "javascript:alert(1)",
    "file:///C:/Windows/System32/calc.exe",
    "",null,undefined,{},42
  ];
  for(const value of invalid)
    assert.equal(trustedStripeWindowsCheckoutUrl(value),false,String(value));
});
