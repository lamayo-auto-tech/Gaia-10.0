import test from "node:test";
import assert from "node:assert/strict";
import {stripeWindowsSubscriptionLedger}
  from "../../services/licensing/windows-stripe-subscription-ledger.mjs";

const orderId="11111111-1111-4111-8111-111111111111";
const tenantId="22222222-2222-4222-8222-222222222222";
const buyerId="33333333-3333-4333-8333-333333333333";
const subscriptionId="sub_TEST123456";
const customerId="cus_TEST123456";
const meta={
  gaia_product:"windows_subscription",gaia_order:orderId,
  gaia_tenant:tenantId,gaia_buyer:buyerId,
  gaia_plan:"starter",gaia_environment:"test"
};
function factory({live=false,spoof=false,alreadyBound=false,updateFails=false,
                   subscriptionActive=true,enabled=true}={}){
  const calls=[];
  const row={
    order_id:orderId,tenant_id:tenantId,buyer_id:buyerId,
    plan_code:"starter",amount_minor:3990,currency:"BRL",environment:"test",
    price_id:"price_TESTMONTHLY1234",checkout_session_id:"cs_test_TEST123456",
    stripe_subscription_id:alreadyBound?subscriptionId:null,
    stripe_customer_id:alreadyBound?customerId:null,state:"pending"
  };
  const result={rowCount:1,rows:[row]};
  const pool={
    async query(sql){
      calls.push(String(sql));
      if(String(sql).includes("FROM gaia_licensing.windows_stripe_subscription_orders"))
        return result;
      throw Error("UNEXPECTED_SQL");
    },
    async connect(){
      return {
        async query(sql){
          calls.push(String(sql));
          if(sql.startsWith("BEGIN")||sql.startsWith("COMMIT")||
             sql.startsWith("ROLLBACK")||sql.includes("pg_advisory_xact_lock"))
            return {rowCount:1,rows:[]};
          if(sql.includes("FROM gaia_licensing.windows_stripe_subscription_orders"))
            return result;
          if(sql.includes("UPDATE gaia_licensing.windows_stripe_subscription_orders"))
            return {rowCount:updateFails?0:1,rows:updateFails?[]:[{order_id:orderId}]};
          throw Error("UNEXPECTED_CLIENT_SQL");
        },
        release(){calls.push("RELEASE");}
      };
    }
  };
  const stripe={
    checkout:{sessions:{
      async retrieve(){
        calls.push("STRIPE_CHECKOUT_GET");
        return {
          livemode:live,mode:"subscription",status:"complete",
          payment_status:"paid",client_reference_id:orderId,
          metadata:spoof?{...meta,gaia_buyer:"attacker"}:meta,
          customer:customerId,subscription:subscriptionId
        };
      },
      async listLineItems(){throw Error("NOT_NEEDED");}
    }},
    subscriptions:{
      async retrieve(){
        calls.push("STRIPE_SUBSCRIPTION_GET");
        return {
          livemode:false,id:subscriptionId,
          status:subscriptionActive?"active":"past_due",
          customer:customerId,metadata:meta
        };
      }
    },
    invoicePayments:{async list(){throw Error("NOT_NEEDED");}},
    invoices:{async retrieve(){throw Error("NOT_NEEDED");}},
    prices:{async retrieve(){throw Error("NOT_NEEDED");}},
    paymentIntents:{async retrieve(){throw Error("NOT_NEEDED");}},
    charges:{async retrieve(){throw Error("NOT_NEEDED");}}
  };
  return {ledger:stripeWindowsSubscriptionLedger({pool,stripe,enabled}),calls};
}

test("verified TEST Checkout binds subscription/customer, not Premium",async()=>{
  const {ledger,calls}=factory();
  const result=await ledger.associateCompletedCheckout(orderId);
  assert.equal(result.bound,true);
  assert.equal(result.licenseIssued,false);
  assert.equal(calls.includes("STRIPE_CHECKOUT_GET"),true);
  assert.equal(calls.includes("STRIPE_SUBSCRIPTION_GET"),true);
  assert.ok(calls.some(s=>s.includes("UPDATE gaia_licensing.windows_stripe_subscription_orders")));
  assert.ok(calls.includes("COMMIT"));
});
test("spoofed metadata and live checkout never reach DB update",async()=>{
  for(const variant of [{spoof:true},{live:true},{subscriptionActive:false}]){
    const {ledger,calls}=factory(variant);
    const result=await ledger.associateCompletedCheckout(orderId);
    assert.equal(result.bound,false);
    assert.equal(result.licenseIssued,false);
    assert.equal(calls.some(s=>s.includes("UPDATE gaia_licensing.windows_stripe_subscription_orders")),false);
  }
});
test("already-bound order never retries Stripe or creates a charge",async()=>{
  const {ledger,calls}=factory({alreadyBound:true});
  const r=await ledger.associateCompletedCheckout(orderId);
  assert.equal(r.bound,true);
  assert.equal(r.alreadyBound,true);
  assert.equal(calls.some(s=>s.startsWith("STRIPE_")),false);
});
test("racing order update triggers ROLLBACK and no licence",async()=>{
  const {ledger,calls}=factory({updateFails:true});
  await assert.rejects(()=>ledger.associateCompletedCheckout(orderId),/BINDING_CONFLICT/);
  assert.ok(calls.includes("ROLLBACK"));
  assert.equal(calls.includes("COMMIT"),false);
});
test("feature disabled rejects before any Stripe or Postgres read",async()=>{
  const {ledger,calls}=factory({enabled:false});
  await assert.rejects(()=>ledger.associateCompletedCheckout(orderId),/LEDGER_DISABLED/);
  assert.equal(calls.length,0);
});
