import test from "node:test";
import assert from "node:assert/strict";
import {completeCommercePasswordRecovery} from "../../client/src/features/commerceRecovery.js";

test("recovery rejects malformed OTP and never calls provider",async()=>{
  let n=0;
  const fetchImpl=async()=>{n++;throw new Error("unexpected")};
  await assert.rejects(completeCommercePasswordRecovery({
    authOrigin:"https://gaia-test.supabase.co/",publishableKey:"sb_publishable_testing",
    email:"buyer@example.com",otp:"123a56",newPassword:"passwordlong123",
    fetchImpl:fetchImpl as typeof fetch
  }),/RECOVERY_INVALID_INPUT/);
  assert.equal(n,0);
});
test("recovery verifies OTP then updates only the confirmed identity password",async()=>{
  const calls:Array<{url:string;options:RequestInit}>=[];
  const fetchImpl=async(input:RequestInfo|URL, options:RequestInit={})=>{
    calls.push({url:String(input),options});
    if(calls.length===1)return new Response(JSON.stringify({access_token:"x".repeat(80),refresh_token:"NOT_USED"}),{status:200});
    return new Response(JSON.stringify({id:"user"}),{status:200});
  };
  await completeCommercePasswordRecovery({
    authOrigin:"https://gaia-test.supabase.co/",publishableKey:"sb_publishable_testing",
    email:"buyer@example.com",otp:"123456",newPassword:"replacementpassword123",
    fetchImpl:fetchImpl as typeof fetch
  });
  assert.equal(calls.length,2);
  assert.match(calls[0]!.url,/\/auth\/v1\/verify$/);
  assert.match(String(calls[0]!.options.body),/"type":"recovery"/);
  assert.match(calls[1]!.url,/\/auth\/v1\/user$/);
  assert.equal(calls[1]!.options.method,"PUT");
  assert.equal((calls[1]!.options.headers as Record<string,string>).Authorization,"Bearer "+"x".repeat(80));
  assert.equal(JSON.stringify(calls).includes("NOT_USED"),false);
});
test("invalid OTP does not permit password update",async()=>{
  let requests=0;
  const fetchImpl=async()=>{requests++;return new Response("{}",{status:403})};
  await assert.rejects(completeCommercePasswordRecovery({
    authOrigin:"https://gaia-test.supabase.co/",publishableKey:"sb_publishable_testing",
    email:"buyer@example.com",otp:"654321",newPassword:"replacementpassword123",
    fetchImpl:fetchImpl as typeof fetch
  }),/RECOVERY_CODE_REJECTED/);
  assert.equal(requests,1);
});
