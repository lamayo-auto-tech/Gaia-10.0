import test from "node:test";
import assert from "node:assert/strict";
import { trustedPicPayCheckoutUrl } from "../../desktop/checkout-url.mjs";

test("PicPay checkout opens hosted HTTPS URL with checkout query params", () => {
  assert.equal(trustedPicPayCheckoutUrl("https://app.picpay.com/checkout/abc123?token=ok"),true);
});
test("PicPay checkout refuses non-PicPay and ambiguous destinations", () => {
  for(const url of [
    "http://app.picpay.com/checkout/abc123",
    "https://app.picpay.com.evil.example/checkout/abc123",
    "https://evil.example/checkout/abc123",
    "https://app.picpay.com/pay/abc123",
    "https://someone@app.picpay.com/checkout/abc123",
    "https://app.picpay.com/checkout/abc123#unsafe",
    "javascript:alert(1)",
    "file:///C:/Windows/system32/calc.exe",
    "https://app.picpay.com/checkout/"+"x".repeat(4096),
    "",null,undefined,{},0
  ]) assert.equal(trustedPicPayCheckoutUrl(url),false,String(url));
});
