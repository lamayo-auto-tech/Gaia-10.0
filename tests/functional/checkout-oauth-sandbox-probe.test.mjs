import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {webcrypto} from "node:crypto";

const source=readFileSync(new URL("../../supabase/functions/gaia-checkout-oauth-sandbox-probe/index.ts",import.meta.url),"utf8");
const js=source.replace("status:number,code:string","status,code")
  .replace("a:string,b:string","a,b")
  .replace("request:Request","request");
const good={
  GAIA_COMMERCE_MODE:"sandbox",
  GAIA_CHECKOUT_OAUTH_SANDBOX_PROBE_ENABLED:"true",
  GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_ID:"sandbox-test-client",
  GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_SECRET:"sandbox-test-secret",
  GAIA_CHECKOUT_OAUTH_OPERATOR_KEY:"Q".repeat(64)
};
function simulated(env=good,{fail=false}={}) {
  let handler,called=0;
  runInNewContext(js,{
    Deno:{env:{get:key=>env[key]},serve:f=>{handler=f}},
    Response,Request,AbortSignal,TextEncoder,crypto:webcrypto,
    fetch:async(url,options)=>{
      called++;
      assert.equal(url,"https://ecommerce-api.svcp.ppay.me/oauth2/token");
      assert.equal(options.method,"POST");
      assert.equal(options.redirect,"error");
      assert.equal(options.headers["Content-Type"],"application/json");
      assert.deepEqual(JSON.parse(options.body),{
        grant_type:"client_credentials",client_id:good.GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_ID,
        client_secret:good.GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_SECRET
      });
      if(fail)return Response.json({error:"invalid_client"},{status:401});
      return Response.json({access_token:"synthetic-token-for-this-unit-test",
        expires_in:300});
    }
  });
  return {handler,called:()=>called};
}
const req=(key=good.GAIA_CHECKOUT_OAUTH_OPERATOR_KEY,body="{}")=>new Request("https://gaia.invalid/",{
  method:"POST",headers:{"x-gaia-probe-key":key,"Content-Type":"application/json"},body
});

test("Checkout OAuth probe is disabled by default even with credentials present",async()=>{
  const x=simulated({...good,GAIA_CHECKOUT_OAUTH_SANDBOX_PROBE_ENABLED:"false"});
  const r=await x.handler(req());
  assert.equal(r.status,503);
  assert.equal((await r.json()).result,"PROBE_DISABLED");
  assert.equal(x.called(),0);
});
test("Checkout OAuth probe never contacts production host or accepts wrong operator",async()=>{
  const x=simulated(good);
  const r=await x.handler(req("wrong-key"));
  assert.equal(r.status,403);
  assert.equal((await r.json()).result,"ACCESS_DENIED");
  assert.equal(x.called(),0);
});
test("Checkout OAuth uses only sandbox token endpoint and strips all tokens",async()=>{
  const x=simulated(good);
  const r=await x.handler(req());
  const data=await r.json();
  assert.equal(r.status,200);
  assert.equal(data.result,"AUTH_CONFIRMED");
  assert.equal(data.chargesCreated,false);
  assert.equal(data.subscriptionsCreated,false);
  assert.equal(data.licenseActivated,false);
  assert.equal(Object.hasOwn(data,"access_token"),false);
  assert.equal(x.called(),1);
});
test("Checkout OAuth wrong credentials are never treated as successful",async()=>{
  const x=simulated(good,{fail:true});
  const r=await x.handler(req());
  const data=await r.json();
  assert.equal(r.status,502);
  assert.equal(data.result,"AUTH_NOT_CONFIRMED");
  assert.equal(x.called(),1);
});
test("Checkout OAuth disallows body-based commands or payment requests",async()=>{
  const x=simulated(good);
  const r=await x.handler(req(good.GAIA_CHECKOUT_OAUTH_OPERATOR_KEY,
    JSON.stringify({action:"create-payment"})));
  assert.equal(r.status,400);
  assert.equal(x.called(),0);
});
