import test from "node:test";
import assert from "node:assert/strict";
import {picpayCheckoutRecurrenceSandbox} from "../../services/licensing/checkout-recurrence-sandbox.mjs";

const base="https://ecommerce-api.svcp.ppay.me";
const prefix=base+"/recurrency/sandbox/v1";
const access="synthetic-untrusted-unit-test-token";
const planId="a5bf5927-1b5a-43d3-9cf3-749e7a5b7727";
const subscriptionId="18df1324-8d5b-43c7-8f5a-f1b05685d238";
const merchantSubscriptionId="2c4d2546-35df-409e-b4d7-d4b224a0a984";
const customer={name:"Maria Silva",email:"maria@example.invalid",
  documentType:"CPF",document:"12345678901"};

function fakeProvider({writes=false,oauthStatus=200,subPlanId=planId}={}) {
  const calls=[];
  const fetchImpl=async (url,options)=>{
    calls.push({url,method:options.method,body:options.body});
    assert.equal(options.redirect,"error");
    assert.ok(options.signal instanceof AbortSignal);
    assert.ok(url.startsWith(base+"/"),"Do not call live API");
    if(url===base+"/oauth2/token"){
      assert.equal(options.method,"POST");
      assert.equal(options.headers["Content-Type"],"application/json");
      assert.equal(JSON.parse(options.body).grant_type,"client_credentials");
      return Response.json({access_token:access,expires_in:300},{status:oauthStatus});
    }
    assert.equal(options.headers.Authorization,"Bearer "+access);
    if(url===prefix+"/plans" && options.method==="GET")
      return Response.json({plans:[{id:planId,billingCycle:"MONTHLY",
        amount:3990,enabled:true,tag:"gaia-starter-test"}]});
    if(url===prefix+"/plans" && options.method==="POST")
      return Response.json({id:planId,billingCycle:"MONTHLY",
        amount:3990,enabled:true});
    if(url===prefix+"/subscriptions" && options.method==="POST")
      return Response.json({id:subscriptionId,planId:subPlanId,
        merchantSubscriptionId,nextBillingDate:"2026-12-16T00:00:00Z"});
    if(url===prefix+"/subscriptions/"+subscriptionId && options.method==="GET")
      return Response.json({
        name:"Private Name",email:"private@buyer.invalid",
        card:{cardNumber:"411111******1111",cardholderName:"Private Name",
          expirationMonth:12,expirationYear:2030},
        document:"12345678901",isActive:true,
        startDate:"2026-11-16T00:00:00Z",endDate:"2026-12-16T00:00:00Z",
        plan:{id:planId},charges:[{id:"secret-charge",status:"Autorizada",
          chargedAt:"2026-11-16T00:00:00Z",amount:3990}]
      });
    if(url===prefix+"/subscriptions/"+subscriptionId+"/cancel" && options.method==="POST")
      return new Response(null,{status:204});
    throw Error("Unexpected endpoint "+url);
  };
  return {calls,client:picpayCheckoutRecurrenceSandbox({
    clientId:"sandbox-only-client-id",clientSecret:"sandbox-only-secret",
    fetchImpl,sandboxWritesApproved:writes
  })};
}

test("Checkout Recurrence authenticates against sandbox, returns no token, and caches concurrent OAuth",async()=>{
  const {client,calls}=fakeProvider();
  const [auth,plans]=await Promise.all([client.authenticate(),client.listPlans()]);
  assert.deepEqual(auth,{environment:"picpay-checkout-sandbox",
    authenticated:true,chargesCreated:false,licensesIssued:false});
  assert.equal(plans[0].amountMinor,3990);
  assert.equal(calls.filter(c=>c.url===base+"/oauth2/token").length,1);
  await client.listPlans();
  assert.equal(calls.filter(c=>c.url===base+"/oauth2/token").length,1);
});

test("Checkout Recurrence denies all sandbox mutations without an explicit flag",async()=>{
  const {client,calls}=fakeProvider();
  await assert.rejects(client.createPlan({code:"starter",totalBillingCycles:12,
    tag:"gaia-starter-monthly"}),/RECURRING_SANDBOX_WRITES_DISABLED/);
  await assert.rejects(client.createSubscription({customer,temporaryCardToken:"temporary-token-for-sdk",
    planId,merchantSubscriptionId}),/RECURRING_SANDBOX_WRITES_DISABLED/);
  await assert.rejects(client.cancelSubscription(subscriptionId),
    /RECURRING_SANDBOX_WRITES_DISABLED/);
  assert.equal(calls.length,0);
});

test("Checkout Recurrence returns only operational subscription fields, never card or buyer PII",async()=>{
  const {client}=fakeProvider();
  await assert.rejects(client.getSubscription("bad/id"),/RECURRING_ID_INVALID/);
  const result=await client.getSubscription(subscriptionId);
  assert.equal(result.planId,planId);
  assert.equal(result.activeAtProvider,true);
  assert.equal(result.entitlementVerified,false);
  const raw=JSON.stringify(result);
  for(const forbidden of ["cardNumber","cardholder","Private Name","private@buyer",
    "secret-charge","12345678901"]) assert.equal(raw.includes(forbidden),false);
});

test("Checkout Recurrence creates only server-priced monthly sandbox plan with bounded cycles",async()=>{
  const {client,calls}=fakeProvider({writes:true});
  const result=await client.createPlan({code:"starter",
    totalBillingCycles:12,tag:"gaia-starter-monthly"});
  assert.equal(result.planId,planId);
  assert.equal(result.amountMinor,3990);
  assert.equal(result.chargeCreated,false);
  const req=calls.find(c=>c.url===prefix+"/plans" && c.method==="POST");
  assert.deepEqual(JSON.parse(req.body),{
    billingCycle:"MONTHLY",amount:3990,totalBillingCycles:12,
    initialGraceCycles:0,tag:"gaia-starter-monthly"
  });
  await assert.rejects(client.createPlan({code:"free",totalBillingCycles:12,
    tag:"gaia-starter-monthly"}),/RECURRING_PLAN_INVALID/);
  await assert.rejects(client.createPlan({code:"starter",totalBillingCycles:0,
    tag:"gaia-starter-monthly"}),/RECURRING_PLAN_SETTINGS_INVALID/);
});

test("Checkout Recurrence only sends SDK card token, never PAN or CVV; no paid access",async()=>{
  const {client,calls}=fakeProvider({writes:true});
  const r=await client.createSubscription({customer,
    temporaryCardToken:"temporary-sdk-token-for-unit-test",planId,merchantSubscriptionId});
  assert.equal(r.subscriptionId,subscriptionId);
  assert.equal(r.licensesIssued,false);
  assert.equal(r.entitlementVerified,false);
  const req=calls.find(c=>c.url===prefix+"/subscriptions" && c.method==="POST");
  assert.deepEqual(JSON.parse(req.body),{
    customer,credit:{temporaryCardToken:"temporary-sdk-token-for-unit-test"},
    planId,merchantSubscriptionId
  });
  assert.equal(JSON.stringify(req).includes("cvv"),false);
  assert.equal(JSON.stringify(req).includes("cardNumber"),false);
});

test("Checkout Recurrence does not trust arbitrary subscription ids or provider mismatch",async()=>{
  const {client,calls}=fakeProvider({writes:true,subPlanId:subscriptionId});
  await assert.rejects(client.createSubscription({customer,
    temporaryCardToken:"temporary-sdk-token-for-unit-test",planId,merchantSubscriptionId}),
    /RECURRING_SUBSCRIPTION_RESPONSE_UNCERTAIN/);
  await assert.rejects(client.cancelSubscription("non-uuid"),/RECURRING_ID_INVALID/);
  assert.equal(calls.filter(c=>c.url.includes("/cancel")).length,0);
});

test("Checkout Recurrence sandbox cancellation uses documented endpoint, does not grant license",async()=>{
  const {client,calls}=fakeProvider({writes:true});
  const outcome=await client.cancelSubscription(subscriptionId);
  assert.equal(outcome.cancelRequestAccepted,true);
  assert.equal(outcome.entitlementVerified,false);
  assert.ok(calls.some(c=>c.url===prefix+"/subscriptions/"+subscriptionId+"/cancel"
    && c.method==="POST"));
});

test("Checkout Recurrence rejects failed OAuth before even reading a subscription",async()=>{
  const {client,calls}=fakeProvider({oauthStatus:401});
  await assert.rejects(client.getSubscription(subscriptionId),/RECURRING_PROVIDER_UNAVAILABLE/);
  assert.equal(calls.length,1);
});
