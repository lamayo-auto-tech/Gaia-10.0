import test from "node:test";
import assert from "node:assert/strict";
import {createWalletPaymentAdapter} from "../../services/licensing/wallet-create-payment.mjs";

const referenceId="123e4567-e89b-42d3-a456-426614174002";
const buyer={firstName:"Maria",lastName:"Silva",document:"12345678901"};
const params={
 referenceId,amountMinor:3990,
 callbackUrl:"https://licensing.example.com/v1/webhooks/picpay-wallet",
 returnUrl:"https://gaia.example.com/checkout/return",
 expiresAt:new Date(Date.now()+900000).toISOString(),buyer
};
const fake=(paymentUrl)=>{
 const calls=[];
 const provider=createWalletPaymentAdapter({
   getAccessToken:async()=>"x".repeat(60),
   fetchImpl:async(url,init)=>{
     calls.push({url,init});
     return new Response(JSON.stringify({referenceId,paymentUrl}),{status:201});
   }
 });
 return {provider,calls};
};
test("accept only official PicPay hosted checkout",async()=>{
 const x=fake("https://app.picpay.com/checkout/legitimate");
 const created=await x.provider.create(params);
 assert.equal(created.referenceId,referenceId);
 assert.equal(x.calls.length,1);
 assert.equal(x.calls[0].url,"https://api.picpay.com/ecommerce/v2/payments");
 const body=JSON.parse(x.calls[0].init.body);
 assert.equal(body.value,39.9);
 assert.equal(body.referenceId,referenceId);
});
test("reject external domains or deceptive checkout paths",async()=>{
 for(const bad of [
   "https://picpay.example.com/checkout/a",
   "https://app.picpay.com.evil.example/checkout/a",
   "https://app.picpay.com/notcheckout/a",
   "http://app.picpay.com/checkout/a",
   "https://app.picpay.com/checkout/a?redirect=https://evil.test",
   "https://user:pass@app.picpay.com/checkout/a"
 ]) {
  const x=fake(bad);
  await assert.rejects(x.provider.create(params),/WALLET_PAYMENT_UNCERTAIN/);
 }
});
