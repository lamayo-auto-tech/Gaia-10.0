import test from "node:test";
import assert from "node:assert/strict";
import {stripeWindowsReadOnlyReconciler} from "../../services/licensing/windows-stripe-reconcile.mjs";

const order={
  orderId:"123e4567-e89b-42d3-a456-426614174002",
  ownerId:"123e4567-e89b-42d3-a456-426614174003",
  provider:"stripe",environment:"test",providerReference:"cs_test_12345678",
  planCode:"starter",amountMinor:3990,currency:"BRL",periodDays:30
};
const metadata={
  gaia_order:order.orderId,gaia_buyer:order.ownerId,
  gaia_plan:"starter",gaia_environment:"test",gaia_product:"windows_30d"
};
function fixtures(){
  const session={
    id:order.providerReference,livemode:false,mode:"payment",
    ui_mode:"hosted_page",status:"complete",payment_status:"paid",
    payment_intent:"pi_test_12345678",
    client_reference_id:order.orderId,
    currency:"brl",amount_total:3990,metadata
  };
  const paymentIntent={
    id:"pi_test_12345678",livemode:false,metadata,status:"succeeded",
    currency:"brl",amount:3990,amount_received:3990,
    latest_charge:"ch_test_12345678"
  };
  const charge={
    id:"ch_test_12345678",livemode:false,payment_intent:"pi_test_12345678",
    currency:"brl",amount:3990,amount_captured:3990,
    paid:true,captured:true,amount_refunded:0,disputed:false,
    created:Math.floor(Date.now()/1000)-120
  };
  const lineItems={has_more:false,data:[{
    quantity:1,amount_total:3990,currency:"brl"
  }]};
  return {session,paymentIntent,charge,lineItems};
}
function sdk(changes={}){
  const f=fixtures(),calls=[];
  const val={...f,...changes};
  const stripe={
    checkout:{sessions:{
      async retrieve(id){
        calls.push(["session",id]);return val.session;
      },
      async listLineItems(id,opts){
        calls.push(["lineItems",id,opts]);return val.lineItems;
      }
    }},
    paymentIntents:{async retrieve(id){
      calls.push(["paymentIntent",id]);return val.paymentIntent;
    }},
    charges:{async retrieve(id){
      calls.push(["charge",id]);return val.charge;
    }}
  };
  return {stripe,calls};
}
test("test-only verified receipt is read-only and NEVER grants Premium",async()=>{
  const {stripe,calls}=sdk();
  const result=await stripeWindowsReadOnlyReconciler(stripe).inspect(order);
  assert.equal(result.verified,true);
  assert.equal(result.state,"settled");
  assert.equal(result.grantsLicense,false);
  assert.equal(result.amountMinor,3990);
  assert.equal(result.deduplicationKey,"stripe:ch_test_12345678");
  assert.deepEqual(calls.map(x=>x[0]),
    ["session","paymentIntent","lineItems","charge"]);
});
test("pending checkout never reads Charge and cannot unlock Premium",async()=>{
  const f=fixtures();
  const {stripe,calls}=sdk({session:{...f.session,payment_status:"unpaid"}});
  const result=await stripeWindowsReadOnlyReconciler(stripe).inspect(order);
  assert.deepEqual(result,{
    verified:false,state:"pending",reason:"STRIPE_PAYMENT_NOT_COMPLETE",
    grantsLicense:false
  });
  assert.deepEqual(calls.map(x=>x[0]),["session"]);
});
test("foreign metadata or refund blocks verified receipt",async()=>{
  const f=fixtures();
  const a=sdk({session:{...f.session,metadata:{...metadata,gaia_buyer:"other"}}});
  const x=await stripeWindowsReadOnlyReconciler(a.stripe).inspect(order);
  assert.equal(x.verified,false);
  assert.equal(x.state,"needs_review");
  const b=sdk({charge:{...f.charge,amount_refunded:3990}});
  const y=await stripeWindowsReadOnlyReconciler(b.stripe).inspect(order);
  assert.equal(y.verified,false);
  assert.equal(y.grantsLicense,false);
});
test("provider outages are retried without a new payment attempt",async()=>{
  const {stripe,calls}=sdk();
  stripe.checkout.sessions.retrieve=async()=>{calls.push(["session_failed"]);throw Error("secret backend error");};
  const r=await stripeWindowsReadOnlyReconciler(stripe).inspect(order);
  assert.deepEqual(r,{verified:false,state:"retry",
    reason:"STRIPE_PROVIDER_READ_FAILED",grantsLicense:false});
  assert.deepEqual(calls,[["session_failed"]]);
});
test("live IDs, wrong environment and invalid SDK are refused before reads",async()=>{
  const {stripe,calls}=sdk();
  const read=stripeWindowsReadOnlyReconciler(stripe);
  for(const wrong of [{providerReference:"cs_live_12345678"},
    {environment:"live"},{provider:"pix_cnpj"}]){
    await assert.rejects(read.inspect({...order,...wrong}),/ORDER_UNTRUSTED/);
  }
  assert.equal(calls.length,0);
  assert.throws(()=>stripeWindowsReadOnlyReconciler({}),/READ_PROVIDER_REQUIRED/);
});
