import test from "node:test";
import assert from "node:assert/strict";
import {windowsProviderOrderStore} from "../../services/licensing/windows-provider-orders.mjs";
import {pixTxidForOrder} from "../../services/licensing/pix-cnpj-contract.mjs";

const oid="123e4567-e89b-42d3-a456-426614174002";
const tenantId="123e4567-e89b-42d3-a456-426614174003";
const buyerId="123e4567-e89b-42d3-a456-426614174004";
const idem="123e4567-e89b-42d3-a456-426614174005";
const req={identity:{verified:true,tenantMembershipVerified:true,tenantId,buyerId},
  provider:"stripe",planCode:"starter",idempotencyKey:idem,
  termsVersion:"gaia-wallet-2026.11.17",privacyVersion:"gaia-privacy-2026.11.17"};

function db({legacy=false,member=true,existing=null}={}){
  const calls=[];let released=false;
  const query=async(sql,args=[])=>{
    calls.push({sql,args});
    if(sql.includes("FROM gaia_licensing.wallet_orders"))
      return {rowCount:legacy?1:0,rows:legacy?[{reference_id:"legacy"}]:[]};
    if(sql.includes("FROM gaia_licensing.account_memberships"))
      return {rowCount:member?1:0,rows:member?[{}]:[]};
    if(sql.includes("FROM gaia_licensing.windows_provider_orders"))
      return {rowCount:existing?1:0,rows:existing?[existing]:[]};
    if(sql.includes("INSERT INTO gaia_licensing.windows_provider_orders")||
       sql.includes("UPDATE gaia_licensing.windows_provider_orders"))
      return {rowCount:1,rows:[{order_id:oid}]};
    return {rowCount:0,rows:[]};
  };
  return {pool:{connect:async()=>({query,release(){released=true;}}),query},
    calls,released:()=>released};
}
test("disabled by default: no SQL is executed",async()=>{
  const a=db();
  await assert.rejects(windowsProviderOrderStore(a.pool).reserve(req),/CHECKOUT_DISABLED/);
  assert.equal(a.calls.length,0);
});
test("authenticated buyer reserves a TEST-only quote under PicPay tenant lock",async()=>{
  const a=db();
  const result=await windowsProviderOrderStore(a.pool,{checkoutEnabled:true}).reserve(req);
  assert.equal(result.reused,false);
  assert.equal(result.checkoutCreated,false);
  assert.equal(a.calls.some(x=>x.sql.includes("pg_advisory_xact_lock")),true);
  const insert=a.calls.find(x=>x.sql.includes("INSERT INTO gaia_licensing.windows_provider_orders"));
  assert.equal(insert.args[5],3990);
  assert.equal(insert.sql.includes("'test'"),true);
  assert.equal(a.calls.at(-1).sql,"COMMIT");
  assert.equal(a.released(),true);
});
test("unresolved PicPay order prevents new purchase and rolls back",async()=>{
  const a=db({legacy:true});
  await assert.rejects(windowsProviderOrderStore(a.pool,{checkoutEnabled:true}).reserve(req),
    /LEGACY_ORDER_RECONCILIATION_REQUIRED/);
  assert.equal(a.calls.some(x=>x.sql==="ROLLBACK"),true);
  assert.equal(a.calls.some(x=>x.sql.includes("INSERT INTO")),false);
});
test("repeated intent returns existing order without new charge",async()=>{
  const a=db({existing:{order_id:oid,buyer_id:buyerId,idempotency_key:idem,provider:"stripe",
    plan_code:"starter",status:"uncertain"}});
  const out=await windowsProviderOrderStore(a.pool,{checkoutEnabled:true}).reserve(req);
  assert.equal(out.reused,true);
  assert.equal(out.checkoutCreated,false);
  assert.equal(a.calls.some(x=>x.sql.includes("INSERT INTO")),false);
});
test("different idempotency or missing membership is rejected",async()=>{
  for(const options of [{existing:{order_id:oid,buyer_id:buyerId,idempotency_key:"other",
    provider:"stripe",plan_code:"starter"}},{member:false}]){
    const a=db(options);
    await assert.rejects(windowsProviderOrderStore(a.pool,{checkoutEnabled:true}).reserve(req));
    assert.equal(a.calls.some(x=>x.sql==="ROLLBACK"),true);
    assert.equal(a.calls.some(x=>x.sql.includes("INSERT INTO")),false);
  }
});
test("another buyer cannot recover the same tenant's pending reference",async()=>{
  const a=db({existing:{order_id:oid,buyer_id:"123e4567-e89b-42d3-a456-426614174009",
    idempotency_key:idem,provider:"stripe",plan_code:"starter",status:"pending"}});
  await assert.rejects(windowsProviderOrderStore(a.pool,{checkoutEnabled:true}).reserve(req),
    /EXISTING_ORDER_REQUIRES_REVIEW/);
  assert.equal(a.calls.some(x=>x.sql==="ROLLBACK"),true);
});
test("provider references and creation state transitions are checked",async()=>{
  const a=db(),s=windowsProviderOrderStore(a.pool,{checkoutEnabled:true});
  assert.equal(await s.claimCreateAttempt(oid,buyerId),true);
  await s.markCreated({orderId:oid,buyerId,provider:"stripe",
    reference:"cs_test_good",url:"https://checkout.stripe.com/c/pay/cs_test_good"});
  await s.markCreated({orderId:oid,buyerId,provider:"pix_cnpj",
    reference:pixTxidForOrder(oid)});
  await assert.rejects(s.markCreated({orderId:oid,buyerId,provider:"stripe",
    reference:"cs_live_bad",url:"https://evil.example/" }),/STRIPE_REFERENCE_INVALID/);
  await assert.rejects(s.markCreated({orderId:oid,buyerId,provider:"pix_cnpj",
    reference:"wrong"}),/PIX_REFERENCE_INVALID/);
  await s.markUncertain(oid,buyerId);
  assert.equal(a.calls.filter(x=>x.sql.includes("UPDATE gaia_licensing")).length,4);
});
