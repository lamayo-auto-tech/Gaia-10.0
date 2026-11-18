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
 assert.equal(typeof body.guestCheckoutEnabled,"boolean");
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

test("Wallet guest endpoint never accepts an unauthenticated fake checkout",async()=>{
 const result=await fetch(HOST+"/v1/wallet/guest-checkout",{
   method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),
   headers:{Authorization:"Bearer invalid-customer",
     "Content-Type":"application/json"},
   body:JSON.stringify({plan:"starter"})
 });
 // Feature disabled = 503. Enabled with invalid buyer token = 401.
 assert.ok([401,503].includes(result.status),String(result.status));
 const payload=await result.json();
 assert.ok(["GUEST_CHECKOUT_NOT_ENABLED","GUEST_SESSION_REQUIRED"].includes(payload.code));
 assert.equal("paymentUrl" in payload,false);
});

test("Read-only guest receipt recovery still enforces a real anonymous buyer session",async()=>{
 const result=await fetch(HOST+"/v1/wallet/guest-subscription",{
   method:"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
   headers:{Authorization:"Bearer invalid-customer"}
 });
 assert.equal(result.status,401);
 const payload=await result.json();
 assert.equal(payload.code,"GUEST_SESSION_REQUIRED");
 assert.equal("transactions" in payload,false);
});
