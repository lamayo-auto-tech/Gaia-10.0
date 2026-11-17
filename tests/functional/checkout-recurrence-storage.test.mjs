import test from "node:test";
import assert from "node:assert/strict";
import {checkoutRecurrencePostgresStore} from "../../services/licensing/checkout-recurrence-storage.mjs";
import {readFileSync} from "node:fs";

const id="7b15b42c-c3bb-4c2c-b39a-3e33ac8040a7";
const tenantId="0d00489d-7f1f-4c82-acfb-aa0a8c60b362";
const buyerId="83b68d20-b4b0-431e-8e99-402f9040e18b";
const providerId="e61af19d-7f39-4c4a-8575-239ba98e1e2d";
function pool({membership=true}={}) {
  const calls=[];
  let phase="draft";
  const client={
    async query(sql,values=[]) {
      calls.push({sql,values});
      if(sql.includes("SELECT 1 FROM gaia_licensing.account_memberships"))
        return {rowCount:membership?1:0,rows:membership?[{exists:true}]:[]};
      if(sql.includes("SET state='creating'")) {
        const allowed=phase==="draft";
        if(allowed)phase="creating";
        return {rowCount:Number(allowed),rows:[]};
      }
      if(sql.includes("SET state='pending'")){
        const allowed=phase==="creating";
        if(allowed)phase="pending";
        return {rowCount:Number(allowed),rows:[]};
      }
      if(sql.includes("SET state='uncertain'")){
        const allowed=phase==="creating";
        if(allowed)phase="uncertain";
        return {rowCount:Number(allowed),rows:[]};
      }
      if(sql.includes("FROM gaia_licensing.checkout_recurrence_subscriptions") &&
         sql.includes("SELECT merchant_subscription_id")) {
        return {rowCount:1,rows:[{merchant_subscription_id:id,
          provider_subscription_id:providerId,state:phase}]};
      }
      if(sql.includes("SET state='cancel_requested'")) {
        const allowed=phase==="pending";
        if(allowed)phase="cancel_requested";
        return {rowCount:Number(allowed),rows:[]};
      }
      if(sql.includes("SET state='cancelled'")) {
        const allowed=phase==="cancel_requested";
        if(allowed)phase="cancelled";
        return {rowCount:Number(allowed),rows:[]};
      }
      return {rowCount:1,rows:[]};
    },
    release(){calls.push({sql:"RELEASE",values:[]});}
  };
  return {calls,connect:async()=>client};
}
const intent={merchantSubscriptionId:id,tenantId,buyerId,planCode:"starter",
  providerPlanId:providerId,amountMinor:3990,termsVersion:"gaia-terms-2026-11-v1",
  privacyVersion:"gaia-privacy-2026-11-v1"};

test("recurrence store verifies private membership before insert, with no buyer card data",async()=>{
  const p=pool();
  const store=checkoutRecurrencePostgresStore(p);
  await store.registerIntent(intent);
  assert.ok(p.calls.some(c=>c.sql.includes("FOR SHARE")));
  assert.ok(p.calls.some(c=>c.sql.includes("INSERT INTO gaia_licensing.checkout_recurrence_subscriptions")));
  assert.ok(p.calls.some(c=>c.sql.includes("INSERT INTO gaia_licensing.checkout_recurrence_events")));
  assert.equal(p.calls[0].sql,"BEGIN");
  assert.ok(p.calls.some(c=>c.sql==="COMMIT"));
  const sql=p.calls.map(c=>c.sql).join("\n");
  assert.equal(sql.includes(buyerId),false,"Identifiers must be SQL parameters");
  assert.equal(sql.includes("temporaryCardToken"),false);
});
test("recurrence store disallows unverified tenant membership and rolls back",async()=>{
  const p=pool({membership:false});
  const s=checkoutRecurrencePostgresStore(p);
  await assert.rejects(s.registerIntent(intent),/RECURRING_STORAGE_UNAVAILABLE/);
  assert.ok(p.calls.some(x=>x.sql==="ROLLBACK"));
  assert.equal(p.calls.some(x=>x.sql.includes("INSERT INTO gaia_licensing.checkout_recurrence_subscriptions")),false);
});
test("recurrence store allows only one create claim and one provider creation",async()=>{
  const p=pool(),s=checkoutRecurrencePostgresStore(p);
  assert.equal(await s.claimCreateAttempt(id),true);
  assert.equal(await s.claimCreateAttempt(id),false);
  await s.markProviderCreated(id,{providerSubscriptionId:providerId,
    nextBillingAt:"2026-12-16T00:00:00Z"});
  await assert.rejects(s.markUncertain(id),/RECURRING_STORAGE_UNAVAILABLE/);
  assert.ok(p.calls.some(x=>x.sql.includes("SET state='pending'")));
});
test("recurrence cancellation is one-shot and tenant-scoped",async()=>{
  const p=pool(),s=checkoutRecurrencePostgresStore(p);
  await s.claimCreateAttempt(id);
  await s.markProviderCreated(id,{providerSubscriptionId:providerId,
    nextBillingAt:null});
  const found=await s.readTenantSubscription({tenantId,merchantSubscriptionId:id});
  assert.equal(found.providerSubscriptionId,providerId);
  assert.equal(await s.claimCancellation({tenantId,merchantSubscriptionId:id}),true);
  assert.equal(await s.claimCancellation({tenantId,merchantSubscriptionId:id}),false);
  await s.markCancellationConfirmed(id);
  assert.ok(p.calls.some(x=>x.sql.includes("SET state='cancelled'")));
});
test("recurrence SQL remains private and forbids duplicate open subscriptions",()=>{
  const sql=readFileSync(new URL("../../services/licensing/migrations/20261116_checkout_recurrence_staging.sql",import.meta.url),"utf8");
  assert.match(sql,/checkout_recurrence_one_open_per_tenant/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/g);
  assert.match(sql,/FROM PUBLIC,anon,authenticated/g);
  assert.doesNotMatch(sql,/CREATE POLICY.*USING\s*\(\s*true\s*\)/i);
});
