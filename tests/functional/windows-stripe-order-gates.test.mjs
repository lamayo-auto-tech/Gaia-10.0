import test from "node:test";
import assert from "node:assert/strict";
import {stripeWindowsSubscriptionOrders} from "../../services/licensing/windows-stripe-subscription-orders.mjs";

const identity=Object.freeze({
  verified:true,tenantMembershipVerified:true,
  userId:"11111111-1111-4111-8111-111111111111",
  tenantId:"22222222-2222-4222-8222-222222222222",
});
const input=Object.freeze({
  identity,planCode:"starter",
  idempotencyKey:"33333333-3333-4333-8333-333333333333",
  termsVersion:"gaia-terms-2026.11.19",privacyVersion:"gaia-privacy-2026.11.19",
  acceptedPolicies:true
});
function fixture({livemode=false,checkoutEnabled=false}={}){
  let providerReads=0,providerWrites=0,dbReads=0;
  const price={id:"price_12345678TEST",type:"recurring",active:true,livemode,
    unit_amount:3990,currency:"brl",billing_scheme:"per_unit",
    recurring:{interval:"month",interval_count:1}};
  const stripe={
    prices:{async retrieve(){providerReads++;return price;}},
    checkout:{sessions:{async create(){providerWrites++;throw Error("NO_NETWORK_EXPECTED");}}}
  };
  const pool={
    async query(){dbReads++;throw Error("NO_DB_EXPECTED");},
    async connect(){dbReads++;throw Error("NO_DB_EXPECTED");}
  };
  const store=stripeWindowsSubscriptionOrders({pool,stripe,
    priceIds:{starter:"price_12345678TEST"},checkoutEnabled,
    returnOrigin:"https://gaia.example.org"});
  return {store,counts:()=>({providerReads,providerWrites,dbReads})};
}
test("subscription checkout is disabled by default without querying Stripe or PostgreSQL",async()=>{
  const f=fixture();
  await assert.rejects(f.store.create(input),/STRIPE_SUBSCRIPTION_TEST_DISABLED/);
  assert.deepEqual(f.counts(),{providerReads:0,providerWrites:0,dbReads:0});
});
test("no identity, agreement or idempotency cannot trigger provider requests",async()=>{
  const f=fixture({checkoutEnabled:true});
  for(const changed of [
    {identity:{...identity,verified:false}},
    {identity:{...identity,tenantMembershipVerified:false}},
    {identity:{...identity,userId:"attacker"}},
    {idempotencyKey:"not-a-uuid"},
    {acceptedPolicies:false},
    {planCode:"free"},
    {termsVersion:"unapproved"},
    {privacyVersion:"unapproved"},
  ]){
    await assert.rejects(f.store.create({...input,...changed}),/STRIPE_SUBSCRIPTION_UNVERIFIED_CHECKOUT/);
  }
  assert.deepEqual(f.counts(),{providerReads:0,providerWrites:0,dbReads:0});
});
test("Stripe LIVE Price is rejected before DB order or any Stripe Checkout create",async()=>{
  const f=fixture({checkoutEnabled:true,livemode:true});
  await assert.rejects(f.store.create(input),/STRIPE_SUBSCRIPTION_TEST_PRICE_INVALID/);
  assert.deepEqual(f.counts(),{providerReads:1,providerWrites:0,dbReads:0});
});
test("missing server-configured Stripe Price cannot start a checkout",async()=>{
  let attempts=0;
  const pool={query:async()=>{attempts++;},connect:async()=>{attempts++;}};
  const stripe={prices:{retrieve:async()=>{attempts++;}},checkout:{sessions:{create:async()=>{attempts++;}}}};
  const store=stripeWindowsSubscriptionOrders({pool,stripe,priceIds:{},checkoutEnabled:true,returnOrigin:"https://gaia.example.org"});
  await assert.rejects(store.create(input),/STRIPE_SUBSCRIPTION_PRICE_NOT_CONFIGURED/);
  assert.equal(attempts,0);
});
