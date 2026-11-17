import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Exercise the ACTUAL deployed Edge Function receipt validator without
// contacting PicPay or creating financial records. Keep the provider mocked.
const source=await readFile(new URL(
  "../../supabase/functions/gaia-wallet-live-gateway/index.ts",import.meta.url
),"utf8");
const from=source.indexOf("function minor(");
const to=source.indexOf("async function checkout(",from);
assert.ok(from>=0 && to>from,"Wallet receipt validator source must exist");
const compiled=ts.transpileModule(source.slice(from,to),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}
}).outputText;
const referenceId="9c5f3850-eeb7-49a8-9cb2-46a98592a3f7";
function provider(status,details){
  const scope={
    UUID:/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    PAYMENTS:"https://api.picpay.com/ecommerce/v2/payments",
    picpayGet:async url=>url.endsWith("/status")?status:details
  };
  return runInNewContext(compiled+"\\nproviderPaymentState;",scope);
}
function details(fields={}){
  return {referenceId,status:"paid",summary:{paid:39.90,refunded:0},...fields};
}
test("PicPay paid status without optional referenceId or authorizationId still verifies",async()=>{
  const result=await provider({status:"paid"},details())(referenceId,3990);
  assert.equal(result.paid,true);
  assert.equal(result.paidMinor,3990);
  assert.equal(result.refundedMinor,0);
});
test("mismatched optional status referenceId fails closed",async()=>{
  await assert.rejects(
    provider({status:"paid",referenceId:"different"},details())(referenceId,3990),
    /PROVIDER_RECEIPT_MISMATCH/
  );
});
test("mismatched authorization IDs fail closed when supplied",async()=>{
  await assert.rejects(
    provider({status:"paid",authorizationId:"one"},details({authorizationId:"two"}))(referenceId,3990),
    /PROVIDER_RECEIPT_MISMATCH/
  );
});
test("invalid explicit authorization ID fails closed",async()=>{
  await assert.rejects(
    provider({status:"paid"},details({authorizationId:""}))(referenceId,3990),
    /PROVIDER_RECEIPT_MISMATCH/
  );
});
test("wrong payment amount never activates paid access",async()=>{
  const result=await provider({status:"paid"},details({summary:{paid:30,refunded:0}}))(referenceId,3990);
  assert.equal(result.paid,false);
});
test("a partial refund always blocks paid access",async()=>{
  const result=await provider({status:"paid"},details({summary:{paid:39.90,refunded:4.90}}))(referenceId,3990);
  assert.equal(result.paid,false);
});
test("status and details disagreeing fail closed",async()=>{
  await assert.rejects(
    provider({status:"created"},details())(referenceId,3990),
    /PROVIDER_RECEIPT_MISMATCH/
  );
});
test("provider details must still match our unique referenceId",async()=>{
  await assert.rejects(
    provider({status:"paid"},details({referenceId:"other"}))(referenceId,3990),
    /PROVIDER_RECEIPT_MISMATCH/
  );
});
