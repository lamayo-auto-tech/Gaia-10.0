import test from "node:test";
import assert from "node:assert/strict";
import {createWalletCheckout} from "../../services/licensing/wallet-checkout.mjs";
import {createWalletPaymentAdapter} from "../../services/licensing/wallet-create-payment.mjs";
import {classifyWalletStatus} from "../../services/licensing/wallet-guard.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174000";
const userId="123e4567-e89b-42d3-a456-426614174001";
const buyer={firstName:"Maria",lastName:"Silva",document:"12345678901"};
const policies={termsVersion:"gaia-terms-2026.11.16",privacyVersion:"gaia-privacy-2026.11.16"};
const approvedPolicies={approvedTermsVersion:policies.termsVersion,approvedPrivacyVersion:policies.privacyVersion};
const makeStore=()=>{
  const intents=[];
  const state=new Map();
  return {
    intents,state,
    async registerOrder(x) {intents.push(x);state.set(x.referenceId,"created");},
    async markCreateAttempt(ref) {if(state.get(ref)!=="created")return false;state.set(ref,"creating");return true;},
    async markProviderIntentCreated(ref,url) {assert.equal(state.get(ref),"creating");assert.match(url,/^https:/);state.set(ref,"pending");},
    async markCreateUncertain(ref) {if(state.get(ref)==="creating")state.set(ref,"uncertain");},
  };
};
test("checkout disabled by default and unauthenticated buyer rejected",async()=>{
  const store=makeStore();
  const paymentAdapter={async create(){throw Error("must not be reached");}};
  const unavailable=createWalletCheckout({store,paymentAdapter});
  await assert.rejects(unavailable.prepareAndCreate({identity:{},plan:"starter",buyer}),/DISABLED/);
  assert.equal(store.intents.length,0);
  const checkout=createWalletCheckout({store,paymentAdapter,enabled:true,...approvedPolicies});
  await assert.rejects(checkout.prepareAndCreate({identity:{userId,tenantId},plan:"starter",buyer}),/AUTHENTICATED/);
  assert.equal(store.intents.length,0);
});
test("authenticated request persists exact plan amount before sending payment",async()=>{
  const store=makeStore();let sent=false;
  const adapter={async create(x){sent=true;assert.equal(store.intents.length,1);
    assert.equal(store.state.get(x.referenceId),"creating");
    assert.equal(x.amountMinor,7990);
    return {paymentUrl:"https://app.picpay.com/checkout/example"};}};
  const checkout=createWalletCheckout({store,paymentAdapter:adapter,enabled:true,...approvedPolicies,callbackUrl:"https://example.org/callback",returnUrl:"https://example.org/return"});
  const r=await checkout.prepareAndCreate({identity:{verified:true,tenantMembershipVerified:true,tenantId,userId},plan:"pro",buyer,...policies});
  assert.equal(sent,true);assert.equal(store.intents[0].buyerId,userId);
  assert.equal(r.licenseActivated,false);assert.equal(store.state.get(r.referenceId),"pending");
});
test("checkout refuses missing or unapproved policy versions before creating an intent",async()=>{
  const store=makeStore();let calls=0;
  const paymentAdapter={async create(){calls++;return {paymentUrl:"https://app.picpay.com/checkout/test"};}};
  const identity={verified:true,tenantMembershipVerified:true,tenantId,userId};
  const disabled=createWalletCheckout({store,paymentAdapter,enabled:true});
  await assert.rejects(disabled.prepareAndCreate({identity,plan:"starter",buyer,...policies}),/LEGAL_DOCUMENTS_NOT_APPROVED/);
  const configured=createWalletCheckout({store,paymentAdapter,enabled:true,...approvedPolicies});
  await assert.rejects(configured.prepareAndCreate({identity,plan:"starter",buyer}),/LEGAL_ACCEPTANCE_REQUIRED/);
  await assert.rejects(configured.prepareAndCreate({identity,plan:"starter",buyer,termsVersion:"gaia-terms-wrong",privacyVersion:policies.privacyVersion}),/LEGAL_ACCEPTANCE_REQUIRED/);
  assert.equal(calls,0);assert.equal(store.intents.length,0);
});
test("ambiguous provider error never retries or issues license",async()=>{
  const store=makeStore();let attempts=0;
  const checkout=createWalletCheckout({store,paymentAdapter:{async create(){attempts++;throw Error("network timeout");}},enabled:true,...approvedPolicies});
  const r=await checkout.prepareAndCreate({identity:{verified:true,tenantMembershipVerified:true,tenantId,userId},plan:"starter",buyer,...policies});
  assert.equal(attempts,1);assert.equal(r.status,"reconciliation_required");
  assert.equal(store.state.get(r.referenceId),"uncertain");assert.equal(r.licenseActivated,false);
});
test("PicPay read status is not a settlement receipt by itself",()=>{
  assert.equal(classifyWalletStatus({referenceId:"order1",expectedReferenceId:"order1",statusResponse:{status:"paid"}}),"verify_order_binding");
});
test("payment adapter rejects invalid URL/price before calling provider",async()=>{
  let attempts=0;
  const adapter=createWalletPaymentAdapter({getAccessToken:async()=>"A".repeat(40),fetchImpl:async()=>{attempts++;throw Error("network");}});
  await assert.rejects(adapter.create({referenceId:"validorder",amountMinor:3990,callbackUrl:"http://localhost/callback",returnUrl:"https://example.org/return",expiresAt:new Date(Date.now()+30000).toISOString(),buyer}),/URL/);
  assert.equal(attempts,0);
});
