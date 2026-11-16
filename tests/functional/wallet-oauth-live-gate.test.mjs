import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

// Sandbox transport only: run the real Edge Function handler inside a VM
// with fake Deno.env and fake fetch. NEVER contact the PicPay network here.
const source=readFileSync(new URL("../../supabase/functions/gaia-wallet-oauth-probe/index.ts", import.meta.url),"utf8");
const executable=source
  .replace(/\ba:\s*string,\s*b:\s*string\b/g,"a, b")
  .replace(/\brequest:\s*Request\b/g,"request");

const base={
  GAIA_COMMERCE_MODE:"sandbox",
  GAIA_WALLET_OAUTH_PROBE_ENABLED:"true",
  GAIA_PICPAY_WALLET_CLIENT_ID:"unit-test-only-client",
  GAIA_PICPAY_WALLET_CLIENT_SECRET:"unit-test-only-secret",
  GAIA_WALLET_OAUTH_PROBE_KEY:"Q".repeat(64)
};

function instantiate(env) {
  let handler;
  let requests=0;
  runInNewContext(executable,{
    Deno:{env:{get:(key)=>env[key]},serve:(fn)=>{handler=fn;}},
    crypto:webcrypto,Response,Request,TextEncoder,AbortSignal,
    console:{warn:()=>{}},
    fetch:async(url,options)=>{
      requests++;
      assert.equal(url,"https://api.picpay.com/oauth2/token");
      assert.equal(options.method,"POST");
      assert.equal(JSON.parse(options.body).grant_type,"client_credentials");
      // A synthetic provider token, never a real PicPay credential.
      return new Response(JSON.stringify({access_token:"T".repeat(25),expires_in:300}),{
        status:200,headers:{"Content-Type":"application/json"}
      });
    }
  });
  assert.equal(typeof handler,"function","Edge handler not registered");
  return {handler,requestCount:()=>requests};
}

const req=(key=base.GAIA_WALLET_OAUTH_PROBE_KEY)=>new Request("https://gaia.invalid/",{
  method:"POST",headers:{"x-gaia-probe-key":key,"Content-Type":"application/json"},body:"{}"
});

test("Wallet live OAuth URL is never called merely because GAIA sandbox is on",async()=>{
  const vm=instantiate(base);
  const response=await vm.handler(req());
  assert.equal(response.status,503);
  assert.equal((await response.json()).result,"LIVE_OAUTH_APPROVAL_REQUIRED");
  assert.equal(vm.requestCount(),0);
});

test("Wallet OAuth refuses invalid operator even with separate live URL approval",async()=>{
  const vm=instantiate({...base,GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED:"true"});
  const response=await vm.handler(req("bad-key"));
  assert.equal(response.status,403);
  assert.equal((await response.json()).result,"ACCESS_DENIED");
  assert.equal(vm.requestCount(),0);
});

test("Wallet approved token-only diagnostic uses mocked PicPay transport",async()=>{
  const vm=instantiate({...base,GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED:"true"});
  const response=await vm.handler(req());
  const output=await response.json();
  assert.equal(response.status,200);
  assert.equal(output.result,"OAUTH_CONFIRMED");
  assert.equal(output.chargesCreated,false);
  assert.equal(output.licenseActivated,false);
  assert.equal(Object.hasOwn(output,"access_token"),false);
  assert.equal(vm.requestCount(),1);
});

test("Wallet probe disabled blocks mock transport even if live URL was approved",async()=>{
  const vm=instantiate({...base,GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED:"true",GAIA_WALLET_OAUTH_PROBE_ENABLED:"false"});
  const response=await vm.handler(req());
  assert.equal(response.status,503);
  assert.equal((await response.json()).result,"PROBE_DISABLED");
  assert.equal(vm.requestCount(),0);
});
