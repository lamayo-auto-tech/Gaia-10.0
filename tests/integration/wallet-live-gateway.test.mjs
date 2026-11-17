import test from "node:test";
import assert from "node:assert/strict";
const HOST="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway";
test("Wallet live backend exposes explicitly approved live charge capability without accepting anonymous orders",async()=>{
 const result=await fetch(HOST+"/health",{
   method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
   headers:{Accept:"application/json"}
 });
 assert.equal(result.status,200);
 const body=await result.json();
 assert.equal(body.service,"gaia-wallet-live-gateway");
 assert.equal(body.paymentMode,"production_wallet_prepaid");
 assert.equal(body.automaticRecurrence,false);
 assert.equal(body.chargesEnabled,true);
});
test("Wallet anonymous requests are denied before they reach PicPay",async()=>{
 const r=await fetch(HOST+"/v1/wallet/checkout",{
   method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),
   headers:{Authorization:"Bearer not-a-real-customer-token",
     "Content-Type":"application/json"},body:"{}"
 });
 assert.equal(r.status,401);
 const data=await r.json();
 assert.equal(data.code,"CONFIRMED_USER_REQUIRED");
 assert.ok(!("paymentUrl" in data));
});
test("Wallet internal settlement route requires exact privileged authorization",async()=>{
 const r=await fetch(HOST+"/internal/reconcile",{
   method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
   headers:{"Content-Type":"application/json"},body:"{}"
 });
 assert.equal(r.status,403);
 const data=await r.json();
 assert.equal(data.code,"OPERATOR_REQUIRED");
});
