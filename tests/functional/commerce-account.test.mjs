import test from "node:test";
import assert from "node:assert/strict";
import {createCommerceAccountService} from "../../services/licensing/commerce-account.mjs";

function harness({ok=true,payload={},verifiedUser={id:"123e4567-e89b-42d3-a456-426614174000",email:"user@example.com",email_confirmed_at:"2026-11-16T12:00:00Z"}}={}) {
  const calls=[];
  const fetchImpl=async(url,options)=>{
    calls.push({url,options});
    if(String(url).endsWith("/auth/v1/user")) return {ok:true,headers:new Headers(),text:async()=>JSON.stringify(verifiedUser)};
    return {ok,headers:new Headers(),text:async()=>JSON.stringify(payload)};
  };
  return {
    calls,
    service:createCommerceAccountService({
      supabaseUrl:"https://gaia-test.supabase.co/",
      publishableKey:"sb_publishable_test_only_not_a_secret",
      fetchImpl
    })
  };
}
test("signup requires strong password and asks for confirmation without returning token",async()=>{
  const h=harness({payload:{id:"abc",access_token:"SHOULD_NOT_LEAK"}});
  await assert.rejects(h.service.signUp({email:"user@example.com",password:"short"}),/INVALID_INPUT/);
  assert.equal(h.calls.length,0);
  const result=await h.service.signUp({email:"user@example.com",password:"verystrongpassword123"});
  assert.deepEqual(result,{confirmationRequired:true,message:"Confira seu e-mail para confirmar o cadastro."});
  assert.equal(h.calls[0].url,"https://gaia-test.supabase.co/auth/v1/signup");
  assert.equal(JSON.stringify(result).includes("SHOULD_NOT_LEAK"),false);
});
test("login accepts only valid session tokens and omits refresh token",async()=>{
  const h=harness({payload:{access_token:"x".repeat(80),refresh_token:"secret_refresh_token",expires_in:3600}});
  const result=await h.service.signIn({email:"user@example.com",password:"correctpass"});
  assert.equal(result.accessToken,"x".repeat(80));
  assert.equal(Object.hasOwn(result,"refreshToken"),false);
  assert.match(h.calls[0].url,/token\?grant_type=password$/);
  assert.equal(h.calls[1].url,"https://gaia-test.supabase.co/auth/v1/user");
  assert.equal(h.calls[1].options.headers.Authorization,"Bearer "+"x".repeat(80));
});
test("commercial login denies a valid token without email confirmation",async()=>{
  const h=harness({
    payload:{access_token:"x".repeat(80),expires_in:3600},
    verifiedUser:{id:"123e4567-e89b-42d3-a456-426614174000",email:"user@example.com",email_confirmed_at:null}
  });
  await assert.rejects(h.service.signIn({email:"user@example.com",password:"correctpass"}),/EMAIL_NOT_VERIFIED/);
  assert.equal(h.calls.length,2);
});
test("commercial login denies anonymous accounts",async()=>{
  const h=harness({
    payload:{access_token:"x".repeat(80),expires_in:3600},
    verifiedUser:{id:"123e4567-e89b-42d3-a456-426614174000",email:"user@example.com",email_confirmed_at:"2026-11-16T12:00:00Z",is_anonymous:true}
  });
  await assert.rejects(h.service.signIn({email:"user@example.com",password:"correctpass"}),/EMAIL_NOT_VERIFIED/);
});
test("recovery does not disclose if email exists",async()=>{
  const a=harness({ok:true,payload:{}});
  const b=harness({ok:false,payload:{msg:"user not found"}});
  const good=await a.service.recover({email:"test@example.com"});
  const bad=await b.service.recover({email:"test@example.com"});
  assert.deepEqual(good,bad);
  assert.match(a.calls[0].url,/\/recover$/);
});
test("unavailable Supabase results in generic errors",async()=>{
  const h=harness({ok:false,payload:{error:"invalid_grant"}});
  await assert.rejects(h.service.signIn({email:"user@example.com",password:"wrongpassword"}),/COMMERCE_AUTH_REJECTED/);
});
