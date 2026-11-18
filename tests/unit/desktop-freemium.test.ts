import test from "node:test";
import assert from "node:assert/strict";
import type {Request} from "express";
import {desktopPremiumRequirement,verifyDesktopPremium}
  from "../../server/src/http/desktop-freemium.js";

const validToken="a".repeat(120);
function request(token=validToken):Request{
  const mock={
    get(name:string){
      return name==="X-Gaia-Commerce-Token"?token:undefined;
    }
  };
  return mock as unknown as Request;
}
function receipt(plan:string,expiresAt:string,status="active") {
  return {plan,status,expiresAt,paymentsEnabled:true};
}
function respond(body:unknown,status=200):typeof fetch{
  return (async (url,init)=>{
    assert.equal(url,
      "https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/my-subscription");
    assert.equal((init?.headers as Record<string,string>)?.Authorization,
      "Bearer "+validToken);
    assert.equal(init?.redirect,"error");
    return Response.json(body,{status});
  }) as typeof fetch;
}
test("Desktop GAIA Free plan can view dashboards and make local drafts; only premium endpoints require a paid tier",()=>{
  assert.equal(desktopPremiumRequirement("/dashboard","GET"),null);
  assert.equal(desktopPremiumRequirement("/plans","GET"),null);
  assert.equal(desktopPremiumRequirement("/plans","POST"),null);
  assert.equal(desktopPremiumRequirement("/integrations","GET"),null);
  assert.equal(desktopPremiumRequirement("/recovery/export","POST"),null);
  assert.equal(desktopPremiumRequirement("/assistant","POST"),"starter");
  assert.equal(desktopPremiumRequirement("/command","POST"),"starter");
  assert.equal(desktopPremiumRequirement("/native-campaigns","POST"),"pro");
  assert.equal(desktopPremiumRequirement("/ad-inventory","GET"),"pro");
  assert.equal(desktopPremiumRequirement("/plans/id/publish","POST"),"pro");
  assert.equal(desktopPremiumRequirement("/campaign-operations/review","POST"),"studio");
});
test("Premium backend refuses requests without a real commerce account",async()=>{
  await assert.rejects(verifyDesktopPremium(request(""),"starter",respond({})),(e:unknown)=>
    (e as {code:string}).code==="BILLING_ACCESS_REQUIRED");
});
test("Premium backend refuses expired, unpaid and lower-tier commercial accounts",async()=>{
  const future=new Date(Date.now()+3600_000).toISOString();
  const past=new Date(Date.now()-3600_000).toISOString();
  for(const [body,required] of [
    [receipt("starter",future,"none"),"starter"],
    [receipt("starter",past),"starter"],
    [receipt("free",future),"starter"],
    [receipt("starter",future),"pro"],
    [receipt("pro",future),"studio"]
  ] as const){
    await assert.rejects(verifyDesktopPremium(request(),required,respond(body)),
      (e:unknown)=>(e as {code:string}).code==="BILLING_ACCESS_REQUIRED");
  }
});
test("Premium backend accepts higher verified plan without trusting renderer claims",async()=>{
  const until=new Date(Date.now()+3600_000).toISOString();
  await verifyDesktopPremium(request(),"starter",respond(receipt("starter",until)));
  await verifyDesktopPremium(request(),"pro",respond(receipt("studio",until)));
  await verifyDesktopPremium(request(),"studio",respond(receipt("studio",until)));
});
test("Paid guest checkout grants premium only through separately authenticated guest receipt",async()=>{
  const future=new Date(Date.now()+3_600_000).toISOString();
  const regular="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/my-subscription";
  const guest="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/guest-subscription";
  const requested:string[]=[];
  const fetchGuest=(async(url,init)=>{
    requested.push(String(url));
    assert.equal((init?.headers as Record<string,string>).Authorization,"Bearer "+validToken);
    return String(url)===regular
      ?Response.json({code:"CONFIRMED_USER_REQUIRED"},{status:401})
      :String(url)===guest
        ?Response.json(receipt("pro",future))
        :Response.json({}, {status:404});
  }) as typeof fetch;
  await verifyDesktopPremium(request(),"starter",fetchGuest);
  await verifyDesktopPremium(request(),"pro",fetchGuest);
  assert.deepEqual(requested,[regular,guest,regular,guest]);
});

test("Unpaid or inaccessible guest cannot bypass server-side premium verification",async()=>{
  const regular="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/my-subscription";
  const guest="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/guest-subscription";
  const until=new Date(Date.now()+3_600_000).toISOString();
  for(const [body,status] of [
    [receipt("free",until,"none"),200],
    [receipt("pro",until,"none"),200],
    [receipt("pro",new Date(Date.now()-1000).toISOString()),200],
    [{code:"GUEST_CHECKOUT_NOT_ENABLED"},503]
  ] as const){
    const routes:string[]=[];
    const mock=(async(url)=>{
      routes.push(String(url));
      return Response.json(String(url)===regular?{code:"CONFIRMED_USER_REQUIRED"}:body,
        {status:String(url)===regular?401:status});
    }) as typeof fetch;
    await assert.rejects(verifyDesktopPremium(request(),"starter",mock),
      (e:unknown)=>["BILLING_ACCESS_REQUIRED","BILLING_PROVIDER_UNAVAILABLE"].includes(
        (e as {code:string}).code));
    assert.deepEqual(routes,[regular,guest]);
  }
});

test("403 from normal subscription never falls back to guest route",async()=>{
  let calls=0;
  const deny=(async()=>{calls++;return Response.json({code:"NOT_AUTHORIZED"},{status:403});}) as typeof fetch;
  await assert.rejects(verifyDesktopPremium(request(),"starter",deny),
    (e:unknown)=>(e as {code:string}).code==="BILLING_ACCESS_REQUIRED");
  assert.equal(calls,1);
});

test("Remote identity or licensing unavailable never grants premium permissions",async()=>{
  // A 401 on the regular membership route now triggers the authenticated
  // guest-status lookup. Both 401 replies must still deny Premium access.
  const seen:string[]=[];
  const unavailableIdentity=(async(url)=>{
    seen.push(String(url));
    return Response.json({}, {status:401});
  }) as typeof fetch;
  await assert.rejects(verifyDesktopPremium(request(),"starter",unavailableIdentity),
    (e:unknown)=>(e as {code:string}).code==="BILLING_ACCESS_REQUIRED");
  assert.deepEqual(seen,[
    "https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/my-subscription",
    "https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/guest-subscription"
  ]);
  // A provider outage MUST NOT fall back to guest or grant Premium.
  await assert.rejects(verifyDesktopPremium(request(),"starter",respond({},503)),
    (e:unknown)=>(e as {code:string}).code==="BILLING_PROVIDER_UNAVAILABLE");
});
