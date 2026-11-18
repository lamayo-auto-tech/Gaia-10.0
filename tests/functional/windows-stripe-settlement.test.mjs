import test from "node:test";
import assert from "node:assert/strict";
import {windowsStripeSettlementStore} from "../../services/licensing/windows-stripe-settlement.mjs";

const orderId="123e4567-e89b-42d3-a456-426614174002";
const tenantId="123e4567-e89b-42d3-a456-426614174003";
const ownerId="123e4567-e89b-42d3-a456-426614174004";
const order={order_id:orderId,tenant_id:tenantId,buyer_id:ownerId,
  provider:"stripe",environment:"test",status:"pending",
  provider_reference:"cs_test_12345678",plan_code:"starter",
  amount_minor:3990,currency:"BRL",period_days:30};
const metadata={gaia_order:orderId,gaia_buyer:ownerId,
  gaia_plan:"starter",gaia_environment:"test",gaia_product:"windows_30d"};
const chargeId="ch_test_12345678";
function stripe({status="paid",refunded=0,disputed=false}={}){
  return {checkout:{sessions:{
    async retrieve(){return {
      id:order.provider_reference,livemode:false,mode:"payment",
      ui_mode:"hosted_page",client_reference_id:orderId,
      amount_total:3990,currency:"brl",metadata,status:"complete",
      payment_status:status,payment_intent:"pi_test_12345678"
    };},
    async listLineItems(){return {has_more:false,data:[
      {quantity:1,amount_total:3990,currency:"brl"}
    ]};}
  }},paymentIntents:{async retrieve(){return {
    id:"pi_test_12345678",livemode:false,metadata,status:"succeeded",
    currency:"brl",amount:3990,amount_received:3990,latest_charge:chargeId
  };}},charges:{async retrieve(){return {
    id:chargeId,livemode:false,payment_intent:"pi_test_12345678",
    currency:"brl",amount:3990,amount_captured:3990,paid:true,
    captured:true,amount_refunded:refunded,disputed,
    created:Math.floor(Date.now()/1000)-30
  };}}};
}
function db({receiptAlready=false,receiptMismatch=false,orderChanged=false}={}){
  const logs=[];let releases=0,commits=0,rollbacks=0;
  const current={...order};
  let previous=null;
  const q=async(sql,args=[])=>{
    logs.push({sql,args});
    if(sql.includes("FROM gaia_licensing.windows_provider_orders")){
      if(sql.includes("FOR UPDATE")&&orderChanged)
        return {rowCount:1,rows:[{...current,amount_minor:7990}]};
      return {rowCount:1,rows:[current]};
    }
    if(sql.includes("INSERT INTO gaia_licensing.windows_provider_receipts")){
      if(!receiptAlready)previous={receipt_id:"1",tenant_id:tenantId,buyer_id:ownerId,
        provider:"stripe",environment:"test",provider_payment_id:chargeId,
        plan_code:"starter",amount_minor:3990,currency:"BRL",
        refunded_minor:0,state:"settled"};
      return {rowCount:receiptAlready?0:1,rows:[{receipt_id:"1"}]};
    }
    if(sql.includes("FROM gaia_licensing.windows_provider_receipts")){
      return {rowCount:1,rows:[receiptMismatch?{...previous??{
        receipt_id:"1",tenant_id:tenantId,buyer_id:ownerId,
        provider:"stripe",environment:"test",provider_payment_id:chargeId,
        plan_code:"starter",amount_minor:3990,currency:"BRL",
        refunded_minor:0,state:"settled"},provider_payment_id:"ch_test_forged"}:
        previous??{receipt_id:"1",tenant_id:tenantId,buyer_id:ownerId,
          provider:"stripe",environment:"test",provider_payment_id:chargeId,
          plan_code:"starter",amount_minor:3990,currency:"BRL",
          refunded_minor:0,state:"settled"}]};
    }
    if(sql.startsWith("UPDATE gaia_licensing.windows_provider_orders"))
      return {rowCount:1,rows:[{order_id:orderId}]};
    if(sql==="COMMIT")commits++;
    if(sql==="ROLLBACK")rollbacks++;
    return {rowCount:0,rows:[]};
  };
  return {pool:{query:q,connect:async()=>({query:q,release(){releases++;}})},
    logs,state:()=>({releases,commits,rollbacks})};
}
test("disabled-by-default financial path never reads a charge or touches DB",async()=>{
  const a=db();
  await assert.rejects(windowsStripeSettlementStore({
    pool:a.pool,stripe:stripe()
  }).reconcile(orderId),/SETTLEMENT_DISABLED/);
  assert.equal(a.logs.length,0);
});
test("independent Stripe TEST reads persist a receipt but never issue a license",async()=>{
  const a=db();
  const r=await windowsStripeSettlementStore({
    pool:a.pool,stripe:stripe(),enabled:true
  }).reconcile(orderId);
  assert.deepEqual(r,{recorded:true,duplicate:false,state:"settled",licenseIssued:false});
  assert.equal(a.state().commits,1);
  assert.equal(a.state().releases,1);
  assert.equal(a.logs.some(x=>x.sql.includes("ON CONFLICT(order_id) DO NOTHING")),true);
  assert.equal(a.logs.some(x=>x.sql.includes("FOR UPDATE")),true);
});
test("same verified Stripe receipt is idempotent and grants no license",async()=>{
  const a=db({receiptAlready:true});
  const r=await windowsStripeSettlementStore({
    pool:a.pool,stripe:stripe(),enabled:true
  }).reconcile(orderId);
  assert.equal(r.recorded,true);
  assert.equal(r.duplicate,true);
  assert.equal(r.licenseIssued,false);
});
test("pending, refunded and disputed receipts are not recorded",async()=>{
  for(const settings of [{status:"unpaid"},{refunded:3990},{disputed:true}]){
    const a=db();
    const r=await windowsStripeSettlementStore({
      pool:a.pool,stripe:stripe(settings),enabled:true
    }).reconcile(orderId);
    assert.equal(r.recorded,false);
    assert.equal(r.licenseIssued,false);
    assert.equal(a.logs.some(x=>x.sql.includes("INSERT INTO")),false);
  }
});
test("re-read change or receipt mismatches trigger transaction rollback",async()=>{
  for(const opts of [{orderChanged:true},{receiptMismatch:true}]){
    const a=db(opts);
    await assert.rejects(windowsStripeSettlementStore({
      pool:a.pool,stripe:stripe(),enabled:true
    }).reconcile(orderId),/SETTLEMENT_(ORDER_CHANGED|RECEIPT_CONFLICT)/);
    assert.equal(a.state().commits,0);
    assert.equal(a.state().rollbacks,1);
    assert.equal(a.state().releases,1);
  }
});
test("wrong order ID never causes a provider request",async()=>{
  const a=db();
  await assert.rejects(windowsStripeSettlementStore({
    pool:a.pool,stripe:stripe(),enabled:true
  }).reconcile("bad-id"),/REFERENCE_INVALID/);
  assert.equal(a.logs.length,0);
});
