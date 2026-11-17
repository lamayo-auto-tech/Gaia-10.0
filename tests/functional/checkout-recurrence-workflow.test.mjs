import test from "node:test";
import assert from "node:assert/strict";
import {checkoutRecurrenceWorkflow} from "../../services/licensing/checkout-recurrence-workflow.mjs";

const tenantId="9f945069-82ca-4a29-b431-b67e67c1f019";
const userId="41b57c97-429d-47d6-abcb-6a5b64be9c01";
const planId="448c6433-fbb8-4eeb-b3c8-3f9e04c2183e";
const subId="c67f94a9-45d0-4210-91e7-ad39615699ec";
const doc="gaia-terms-2026-11-v1";
const privacy="gaia-privacy-2026-11-v1";
const identity={verified:true,emailVerified:true,tenantMembershipVerified:true,
  tenantRole:"owner",tenantId,userId,recentMfaVerified:true};
const customer={name:"Maria Silva",email:"maria@example.invalid",
  documentType:"CPF",document:"12345678901"};
const cardToken="temporary-sdk-token-for-a-unit-test";

function fixture({enabled=true,providerError=false,accept=false}={}) {
  const events=[];let id=null;
  const store={
    async registerIntent(x){events.push({kind:"persist",data:x});id=x.merchantSubscriptionId;},
    async claimCreateAttempt(x){events.push({kind:"claim",id:x});return true;},
    async markProviderCreated(x,info){events.push({kind:"provider_created",id:x,info});},
    async markUncertain(x){events.push({kind:"uncertain",id:x});},
    async readTenantSubscription({tenantId:t,merchantSubscriptionId:x}){
      events.push({kind:"read",tenantId:t,id:x});
      return accept?{providerSubscriptionId:subId}:null;
    },
    async claimCancellation(x){events.push({kind:"claim_cancel",data:x});return true;},
    async markCancellationConfirmed(x){events.push({kind:"cancelled",id:x});}
  };
  const provider={
    async createSubscription(x){
      events.push({kind:"provider_create",data:x});
      if(providerError)throw Error("The network failed after provider acceptance");
      return {subscriptionId:subId,nextBillingDate:"2026-12-16T00:00:00Z"};
    },
    async cancelSubscription(x){
      events.push({kind:"provider_cancel",id:x});
      if(providerError)throw Error("Unknown cancellation state");
      return {cancelRequestAccepted:true};
    }
  };
  const wf=checkoutRecurrenceWorkflow({store,provider,providerPlanIds:{starter:planId},
    approvedTermsVersion:doc,approvedPrivacyVersion:privacy,
    sandboxWritesApproved:enabled});
  const subscribe=()=>wf.subscribe({identity,planCode:"starter",customer,
    temporaryCardToken:cardToken,acceptedTermsVersion:doc,
    acceptedPrivacyVersion:privacy,consentToRecurringCharges:true});
  return {wf,events,subscribe,getId:()=>id};
}
test("recurrence subscription is disarmed until sandbox write approval",async()=>{
  const f=fixture({enabled:false});
  await assert.rejects(f.subscribe(),/RECURRING_BILLING_DISABLED/);
  assert.equal(f.events.length,0);
});
test("recurrence requires verified buyer, legal acceptance and explicit recurring consent",async()=>{
  const f=fixture();
  const base={identity,planCode:"starter",customer,temporaryCardToken:cardToken,
    acceptedTermsVersion:doc,acceptedPrivacyVersion:privacy,
    consentToRecurringCharges:true};
  for(const changes of [
    {identity:{...identity,emailVerified:false}},
    {identity:{...identity,tenantMembershipVerified:false}},
    {consentToRecurringCharges:false}
  ])await assert.rejects(f.wf.subscribe({...base,...changes}),
    /RECURRING_CONSENT_OR_IDENTITY_REQUIRED/);
  await assert.rejects(f.wf.subscribe({...base,acceptedTermsVersion:"wrong"}),
    /RECURRING_POLICY_APPROVAL_REQUIRED/);
  assert.equal(f.events.length,0);
});
test("recurrence persists intent and claims one attempt before any external request",async()=>{
  const f=fixture();
  const result=await f.subscribe();
  assert.deepEqual(f.events.map(x=>x.kind),
    ["persist","claim","provider_create","provider_created"]);
  assert.equal(f.events[0].data.amountMinor,3990);
  assert.equal(f.events[0].data.tenantId,tenantId);
  assert.equal(f.events[0].data.providerPlanId,planId);
  assert.equal(f.events[2].data.merchantSubscriptionId,f.getId());
  assert.equal(JSON.stringify(f.events[0].data).includes(cardToken),false);
  assert.equal(result.status,"pending_reconciliation");
  assert.equal(result.licenseActivated,false);
});
test("recurrence unknown provider response never retries, double-charges or issues license",async()=>{
  const f=fixture({providerError:true});
  const result=await f.subscribe();
  assert.equal(result.status,"manual_reconciliation_required");
  assert.equal(result.licenseActivated,false);
  assert.equal(f.events.filter(x=>x.kind==="provider_create").length,1);
  assert.equal(f.events.filter(x=>x.kind==="uncertain").length,1);
});
test("recurrence cancellation requires recent MFA and membership",async()=>{
  const f=fixture({accept:true});
  const bad={...identity,recentMfaVerified:false};
  await assert.rejects(f.wf.cancel({identity:bad,merchantSubscriptionId:subId}),
    /RECURRING_CANCELLATION_NOT_AUTHORIZED/);
  assert.equal(f.events.length,0);
});
test("recurrence cancellation checks tenant before provider and confirms provider result",async()=>{
  const f=fixture({accept:true});
  const r=await f.wf.cancel({identity,merchantSubscriptionId:subId});
  assert.deepEqual(f.events.map(x=>x.kind),
    ["read","claim_cancel","provider_cancel","cancelled"]);
  assert.equal(r.status,"cancelled_at_provider");
  assert.equal(r.licenseActivated,false);
});
test("recurrence ambiguous cancellation does not assert provider cancellation",async()=>{
  const f=fixture({accept:true,providerError:true});
  const r=await f.wf.cancel({identity,merchantSubscriptionId:subId});
  assert.equal(r.status,"cancellation_requires_reconciliation");
  assert.equal(f.events.filter(x=>x.kind==="cancelled").length,0);
});
