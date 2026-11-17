import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parsePicPayCheckoutWebhook,checkoutWebhookInbox
} from "../../services/licensing/checkout-recurrence-webhook.mjs";
import {checkoutRecurrencePostgresStore} from "../../services/licensing/checkout-recurrence-storage.mjs";
import {checkoutRecurrenceReconciliation} from "../../services/licensing/checkout-recurrence-reconciliation.mjs";
import {picpayCheckoutRecurrenceSandbox} from "../../services/licensing/checkout-recurrence-sandbox.mjs";
const subId="3f9582ce-630f-48b8-98e8-8fae18458225";
const merchantId="cd1830d6-4e1e-4877-b5ec-bb620d90c908";
const planId="e1ff0fd7-9f62-487c-ae8b-49957793ec36";
const chargeId="5b6d5877-7a53-451e-998c-c9424936675c";
const transactionId="42d6b7d0-2bc6-4b3b-9d98-3a946008f77e";
const webhookToken="W".repeat(48);
const body=()=>JSON.stringify({
  type:"PAYMENT",id:chargeId,eventDate:"2026-11-17T11:00:00-03:00",
  merchantDocument:"12345678901234",
  data:{merchantChargeId:merchantId,status:"PAID",amount:3990,
    customer:{document:"SENSITIVE_CPF",name:"SENSITIVE_NAME",email:"secret@example.com"},
    transactions:[{transactionId,paymentType:"CREDIT",status:"PAID",
      amount:3990,refundedAmount:0,credit:{cardholderName:"SENSITIVE_CARD"}}]}
});
function input(rawBody=body(),authorization=webhookToken,eventType="TransactionUpdateMessage"){
  return {authorization,eventType,rawBody,webhookToken};
}
test("Checkout webhook verifies operator token before even parsing untrusted payload",()=>{
  assert.throws(()=>parsePicPayCheckoutWebhook(input("{invalid","bad")),
    /CHECKOUT_WEBHOOK_UNAUTHORIZED/);
  assert.throws(()=>parsePicPayCheckoutWebhook(input(body(),webhookToken,"Challenge3dsUpdateMessage")),
    /CHECKOUT_WEBHOOK_EVENT_UNSUPPORTED/);
  assert.throws(()=>parsePicPayCheckoutWebhook(input("x".repeat(18000))),
    /CHECKOUT_WEBHOOK_BODY_INVALID/);
  assert.throws(()=>parsePicPayCheckoutWebhook(input("{}")),
    /CHECKOUT_WEBHOOK_PAYLOAD_INVALID/);
});
test("Checkout webhook discards customer identifiers and never asserts paid access",()=>{
  const data=parsePicPayCheckoutWebhook(input());
  assert.equal(data.providerChargeId,chargeId);
  assert.equal(data.merchantChargeId,merchantId);
  assert.equal(data.transactions[0].providerTransactionId,transactionId);
  assert.equal(data.entitlementVerified,false);
  assert.equal(data.licenseActivated,false);
  const stored=JSON.stringify(data);
  for(const forbidden of ["SENSITIVE_CPF","SENSITIVE_NAME","SENSITIVE_CARD",
    "secret@example.com","merchantDocument","cardholderName"])
    assert.ok(!stored.includes(forbidden),forbidden);
});
test("Checkout inbox refuses disabled writes and accepts valid events idempotently",async()=>{
  const events=new Set(),calls=[];
  const store={async enqueueWebhookHint(e){
    calls.push(e);if(events.has(e.eventFingerprint))return false;
    events.add(e.eventFingerprint);return true;
  }};
  const disabled=checkoutWebhookInbox({store,webhookToken});
  await assert.rejects(disabled.receive(input()),/CHECKOUT_WEBHOOK_DISABLED/);
  assert.equal(calls.length,0);
  const enabled=checkoutWebhookInbox({store,webhookToken,enabled:true});
  assert.equal((await enabled.receive(input())).status,"queued_for_reconciliation");
  const replay=await enabled.receive(input());
  assert.equal(replay.status,"duplicate");
  assert.equal(replay.licenseActivated,false);
});
test("Checkout postgres store writes sanitized hints and independent provider charge observations",async()=>{
  const sql=[],rows=[];
  const mock={
    connect:async()=>({release(){},async query(query,values=[]){
      sql.push(query);rows.push(values);
      if(query.includes("SELECT merchant_subscription_id,provider_subscription_id,"))
        return {rowCount:1,rows:[{
          merchant_subscription_id:merchantId,
          provider_subscription_id:subId,provider_plan_id:planId,
          amount_minor:3990,state:"pending"}]};
      return {rowCount:1,rows:[{event_fingerprint:"ok"}]};
    }})
  };
  const store=checkoutRecurrencePostgresStore(mock);
  assert.equal(await store.enqueueWebhookHint(parsePicPayCheckoutWebhook(input())),true);
  const bound=await store.readForReconciliation(merchantId);
  assert.equal(bound.expectedAmountMinor,3990);
  const result=await store.recordProviderSnapshot({
    merchantSubscriptionId:merchantId,
    snapshot:{providerSubscriptionId:subId,providerPlanId:planId,
      planAmountMinor:3990,billingCycle:"MONTHLY",activeAtProvider:true,
      charges:[{providerChargeId:chargeId,providerStatus:"Autorizada",
        amountMinor:3990,chargedAt:"2026-11-17T11:00:00-03:00"}]}
  });
  assert.equal(result.status,"observed_pending_final_receipt");
  assert.equal(result.paymentVerified,false);
  assert.equal(result.licenseActivated,false);
  assert.ok(sql.some(q=>q.includes("checkout_recurrence_webhook_inbox")));
  assert.ok(sql.some(q=>q.includes("checkout_recurrence_charge_observations")));
  assert.ok(sql.some(q=>q.includes("FOR UPDATE")));
  const data=JSON.stringify(rows);
  for(const forbidden of ["SENSITIVE_CPF","SENSITIVE_NAME","SENSITIVE_CARD"])
    assert.equal(data.includes(forbidden),false);
});
test("Provider-read reconciliation never grants a license based on active flag or webhook hint",async()=>{
  const events=[];
  const store={
    async readForReconciliation(){return {merchantSubscriptionId:merchantId,
      providerSubscriptionId:subId,providerPlanId:planId,expectedAmountMinor:3990}},
    async recordProviderSnapshot({snapshot}){
      events.push(snapshot);
      return {status:"observed_pending_final_receipt",observedCharges:1,
        paymentVerified:false,licenseActivated:false};
    }
  };
  const provider={async getSubscriptionForReconciliation(id){
    assert.equal(id,subId);
    return {providerSubscriptionId:subId,providerPlanId:planId,
      planAmountMinor:3990,activeAtProvider:true,billingCycle:"MONTHLY",
      charges:[{providerChargeId:chargeId,providerStatus:"PAID",
        amountMinor:3990,chargedAt:"2026-11-17T11:00:00-03:00"}],
      entitlementVerified:false};
  }};
  const flow=checkoutRecurrenceReconciliation({store,provider});
  const result=await flow.reconcileOne(merchantId);
  assert.equal(result.status,"observed_pending_final_receipt");
  assert.equal(result.licenseActivated,false);
  assert.equal(result.paymentVerified,false);
  assert.equal(events.length,1);
});
test("Provider recurring GET redacts cardholder PII and keeps charge id only for backend reconciliation",async()=>{
  const calls=[];
  const client=picpayCheckoutRecurrenceSandbox({
    clientId:"sandbox-only-client-id",clientSecret:"sandbox-only-secret",
    fetchImpl:async(url,options)=>{
      calls.push(url);
      if(url.endsWith("/oauth2/token"))
        return Response.json({access_token:"a".repeat(50),expires_in:300});
      assert.match(url,/\/subscriptions\//);
      assert.equal(options.method,"GET");
      return Response.json({isActive:true,card:{cardNumber:"SENSITIVE_CARD"},
        name:"SENSITIVE_NAME",email:"secret@example.com",document:"SENSITIVE_CPF",
        plan:{id:planId,billingCycle:"MONTHLY",amount:3990},
        charges:[{id:chargeId,status:"Autorizada",chargedAt:"2026-11-17T11:00:00-03:00",
          amount:3990}]});
    }
  });
  const data=await client.getSubscriptionForReconciliation(subId);
  assert.equal(data.providerSubscriptionId,subId);
  assert.equal(data.charges[0].providerChargeId,chargeId);
  assert.equal(data.entitlementVerified,false);
  for(const forbidden of ["SENSITIVE_CARD","SENSITIVE_NAME","SENSITIVE_CPF","secret@example.com"])
    assert.equal(JSON.stringify(data).includes(forbidden),false);
  assert.equal(calls.length,2);
});
test("Private webhook ledger and Supabase Edge ingress are locked until official secrets",()=>{
  const sql=readFileSync(new URL("../../services/licensing/migrations/20261117_checkout_webhook_inbox.sql",import.meta.url),"utf8");
  const edge=readFileSync(new URL("../../supabase/functions/gaia-checkout-webhook-sandbox/index.ts",import.meta.url),"utf8");
  assert.match(sql,/checkout_recurrence_webhook_inbox/);
  assert.match(sql,/checkout_recurrence_charge_observations/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);
  assert.match(sql,/FROM PUBLIC,anon,authenticated/);
  assert.doesNotMatch(sql,/CREATE POLICY.*USING\s*\(\s*true\s*\)/i);
  assert.match(edge,/GAIA_CHECKOUT_WEBHOOK_ENABLED/);
  assert.match(edge,/GAIA_PICPAY_CHECKOUT_SANDBOX_WEBHOOK_TOKEN/);
  assert.match(edge,/SUPABASE_DB_URL/);
  assert.match(edge,/ON CONFLICT \(event_fingerprint\) DO NOTHING/);
  assert.match(edge,/WEBHOOK_DISABLED/);
  assert.match(edge,/paymentVerified:false,licenseActivated:false,chargesCreated:false/);
});
