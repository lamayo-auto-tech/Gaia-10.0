import test from "node:test";
import assert from "node:assert/strict";

const BASE="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-picpay-link-gateway";

test("Real Supabase PicPay Link gateway responds but refuses commercial payment mode until approved",async()=>{
  const res=await fetch(BASE+"/health",{
    method:"GET",cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(12000),
    headers:{Accept:"application/json"}
  });
  assert.equal(res.status,200,"Production payment gateway health must respond safely");
  const data=await res.json();
  assert.equal(data.service,"gaia-picpay-link-gateway");
  assert.equal(data.mode,"one_time");
  assert.equal(data.automaticRecurrence,false);
  assert.equal(data.licenseActivated,false);
  // Never silently activate production billing from test code.
  assert.equal(data.paymentsEnabled,false);
});
test("Real Supabase payment creation requires verified commercial account before anything else",async()=>{
  // Invalid JWT is intentionally supplied; NO payment payload/customer data.
  const res=await fetch(BASE+"/v1/paymentlink/checkout",{
    method:"POST",cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer invalid-token",Accept:"application/json",
      "Content-Type":"application/json"},
    body:"{}"
  });
  assert.equal(res.status,401);
  const data=await res.json();
  assert.equal(data.code,"CONFIRMED_LOGIN_REQUIRED");
  assert.ok(!("paymentUrl" in data));
});

test("Live PicPay Link webhook is deliberately disabled until provider-authenticated rollout",async()=>{
  const url="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-picpay-link-webhook";
  const res=await fetch(url,{
    method:"POST",cache:"no-store",redirect:"error",
    signal:AbortSignal.timeout(12000),
    headers:{"Content-Type":"application/json","event-type":"TransactionPaymentMessage"},
    body:"{}"
  });
  assert.equal(res.status,503);
  const json=await res.json();
  assert.equal(json.code,"WEBHOOK_DISABLED");
  assert.equal(json.licenseActivated,false);
});
