import test from "node:test";
import assert from "node:assert/strict";
import {stripeWindowsSubscriptionLedger}
  from "../../services/licensing/windows-stripe-subscription-ledger.mjs";

const now=Math.floor(Date.now()/1000);
const orderId="11111111-1111-4111-8111-111111111111";
const tenantId="22222222-2222-4222-8222-222222222222";
const buyerId="33333333-3333-4333-8333-333333333333";
const priceId="price_TESTMONTHLY1234";
const subscriptionId="sub_TEST123456";
const customerId="cus_TEST123456";
const invoiceId="in_TEST123456";
const piId="pi_TEST123456";
const chargeId="ch_TEST123456";
const metadata={
  gaia_product:"windows_subscription",gaia_order:orderId,
  gaia_tenant:tenantId,gaia_buyer:buyerId,gaia_plan:"starter",
  gaia_environment:"test"
};
const row={
  order_id:orderId,tenant_id:tenantId,buyer_id:buyerId,
  plan_code:"starter",amount_minor:3990,currency:"BRL",
  environment:"test",price_id:priceId,
  checkout_session_id:"cs_test_TEST123456",stripe_subscription_id:subscriptionId,
  stripe_customer_id:customerId,state:"pending"
};
function mock({duplicate=false,refreshFails=false}={}){
  const calls=[];
  const stripe={
    checkout:{sessions:{
      async retrieve(){return {
        id:row.checkout_session_id,livemode:false,mode:"subscription",
        status:"complete",payment_status:"paid",
        client_reference_id:orderId,metadata,subscription:subscriptionId,
        customer:customerId,url:null
      };},
      async listLineItems(){return {
        has_more:false,data:[{price:priceId,quantity:1}]
      };}
    }},
    subscriptions:{async retrieve(){return {
      id:subscriptionId,livemode:false,status:"active",
      latest_invoice:invoiceId,customer:customerId,metadata,
      items:{data:[{price:priceId,quantity:1,
        current_period_end:now+2592000}]}
    };}},
    invoices:{async retrieve(){return {
      id:invoiceId,livemode:false,status:"paid",
      currency:"brl",amount_paid:3990,amount_remaining:0,
      customer:customerId,
      parent:{subscription_details:{subscription:subscriptionId}},
      status_transitions:{paid_at:now-120}
    };}},
    invoicePayments:{async list(){return {
      has_more:false,data:[{
        id:"inpay_TEST123456",livemode:false,invoice:invoiceId,
        status:"paid",amount_paid:3990,
        payment:{type:"payment_intent",payment_intent:piId}
      }]
    };}},
    prices:{async retrieve(){return {
      id:priceId,active:true,livemode:false,currency:"brl",
      unit_amount:3990,type:"recurring",
      recurring:{interval:"month",interval_count:1},billing_scheme:"per_unit"
    };}},
    paymentIntents:{async retrieve(){return {
      id:piId,livemode:false,status:"succeeded",currency:"brl",
      amount_received:3990,latest_charge:chargeId
    };}},
    charges:{async retrieve(){return {
      id:chargeId,livemode:false,payment_intent:piId,
      currency:"brl",amount_captured:3990,paid:true,captured:true,
      amount_refunded:0,disputed:false
    };}}
  };
  const receipt={
    order_id:orderId,tenant_id:tenantId,buyer_id:buyerId,
    plan_code:"starter",amount_minor:3990,
    payment_intent_id:piId,charge_id:chargeId,
    stripe_subscription_id:subscriptionId,state:"settled"
  };
  const client={
    async query(sql){
      calls.push(String(sql));
      if(sql.startsWith("BEGIN")||sql.startsWith("COMMIT")||
         sql.startsWith("ROLLBACK")||sql.includes("pg_advisory_xact_lock"))
        return {rowCount:1,rows:[]};
      if(sql.includes("FROM gaia_licensing.windows_stripe_subscription_orders"))
        return {rowCount:1,rows:[row]};
      if(sql.includes("INSERT INTO gaia_licensing.windows_stripe_paid_invoices"))
        return {rowCount:duplicate?0:1,rows:duplicate?[]:[{invoice_id:invoiceId}]};
      if(sql.includes("FROM gaia_licensing.windows_stripe_paid_invoices"))
        return {rowCount:1,rows:[receipt]};
      if(sql.includes("UPDATE gaia_licensing.windows_stripe_paid_invoices"))
        return {rowCount:refreshFails?0:1,rows:refreshFails?[]:[{invoice_id:invoiceId}]};
      if(sql.includes("UPDATE gaia_licensing.windows_stripe_subscription_orders"))
        return {rowCount:1,rows:[{order_id:orderId}]};
      throw Error("UNEXPECTED_SQL_"+sql);
    },
    release(){calls.push("RELEASE");}
  };
  const pool={
    async query(sql){
      calls.push(String(sql));
      if(String(sql).includes("FROM gaia_licensing.windows_stripe_subscription_orders"))
        return {rowCount:1,rows:[row]};
      throw Error("UNEXPECTED_POOL_QUERY");
    },
    async connect(){return client}
  };
  return {ledger:stripeWindowsSubscriptionLedger({pool,stripe,enabled:true}),calls};
}
test("fresh TEST payment is recorded, reconciled before COMMIT, never activates Premium",async()=>{
  const {ledger,calls}=mock();
  const response=await ledger.reconcile(orderId);
  assert.equal(response.recorded,true);
  assert.equal(response.duplicate,false);
  assert.equal(response.licenseIssued,false);
  const i=calls.findIndex(x=>x.startsWith("UPDATE gaia_licensing.windows_stripe_paid_invoices"));
  const j=calls.findIndex(x=>x.startsWith("UPDATE gaia_licensing.windows_stripe_subscription_orders"));
  const k=calls.findIndex(x=>x==="COMMIT");
  assert.ok(i>=0&&j>i&&k>j);
  assert.match(calls[i],/last_reconciled_at=now\(\)/);
  assert.equal(calls.at(-1),"RELEASE");
});
test("duplicate invoice refreshes provider-proof timestamp without creating second payment",async()=>{
  const {ledger,calls}=mock({duplicate:true});
  const response=await ledger.reconcile(orderId);
  assert.equal(response.recorded,true);
  assert.equal(response.duplicate,true);
  assert.equal(response.licenseIssued,false);
  assert.ok(calls.some(x=>x.includes("UPDATE gaia_licensing.windows_stripe_paid_invoices")));
});
test("failed refresh rolls back, preventing a stale invoice from being used for issuance",async()=>{
  const {ledger,calls}=mock({refreshFails:true});
  await assert.rejects(()=>ledger.reconcile(orderId),
    /STRIPE_SUBSCRIPTION_RECEIPT_REFRESH_FAILED/);
  assert.equal(calls.includes("ROLLBACK"),true);
  assert.equal(calls.includes("COMMIT"),false);
});
test("disabled ledger cannot read account or provider details",async()=>{
  const {ledger}=mock();
  const notEnabled=stripeWindowsSubscriptionLedger({
    pool:{query:async()=>{throw Error("MUST_NOT_QUERY")},connect:async()=>{throw Error("MUST_NOT_CONNECT")}},
    stripe:{
      checkout:{sessions:{retrieve:async()=>{throw Error("MUST_NOT_CALL")},listLineItems:async()=>{throw Error("MUST_NOT_CALL")}}},
      subscriptions:{retrieve:async()=>{}},invoices:{retrieve:async()=>{}},
      invoicePayments:{list:async()=>{}},
      prices:{retrieve:async()=>{}},paymentIntents:{retrieve:async()=>{}},
      charges:{retrieve:async()=>{}}
    }
  });
  assert.equal(typeof ledger.reconcile,"function");
  await assert.rejects(()=>notEnabled.reconcile(orderId),
    /STRIPE_SUBSCRIPTION_LEDGER_DISABLED/);
});
