import test from "node:test";
import assert from "node:assert/strict";
import {createGaiaCommerceIdentityVerifier} from "../../services/licensing/commerce-auth.mjs";

const userId="123e4567-e89b-42d3-a456-426614174001";
const tenantId="123e4567-e89b-42d3-a456-426614174000";
const make=({user={},rows=[{tenant_id:tenantId,role:"owner"}],responseOk=true}={})=>{
  let requests=0,queries=0;
  const fetchImpl=async(url,opt)=>{requests++;assert.equal(url,"https://test.supabase.co/auth/v1/user");
    assert.equal(opt.method,"GET");
    return {ok:responseOk,headers:new Headers(),text:async()=>JSON.stringify({
      id:userId,email:"buyer@example.invalid",email_confirmed_at:"2026-11-16T10:00:00Z",...user
    })};};
  const pool={query:async(sql,args)=>{queries++;assert.match(sql,/account_memberships/);
    assert.equal(args[0],userId);return {rowCount:rows.length,rows};}};
  return {verify:createGaiaCommerceIdentityVerifier({supabaseUrl:"https://test.supabase.co/",publishableKey:"sb_publishable_fake",pool,fetchImpl}),count:()=>({requests,queries})};
};
test("unconfirmed email never becomes a buyer",async()=>{
  const x=make({user:{email_confirmed_at:null}});
  assert.equal(await x.verify("a".repeat(44)),null);assert.equal(x.count().queries,0);
});
test("missing membership cannot unlock checkout",async()=>{
  const x=make({rows:[]});
  assert.equal(await x.verify("a".repeat(44)),null);
});
test("multiple active billing memberships fail closed",async()=>{
  const x=make({rows:[{tenant_id:tenantId,role:"owner"},{tenant_id:"123e4567-e89b-42d3-a456-426614174002",role:"owner"}]});
  assert.equal(await x.verify("a".repeat(44)),null);
});
test("confirmed user and single private membership become verified identity",async()=>{
  const x=make();
  assert.deepEqual(await x.verify("a".repeat(44)),{
    verified:true,tenantMembershipVerified:true,userId,tenantId,role:"owner"
  });
});
test("no network for empty or malformed access token",async()=>{
  const x=make();
  assert.equal(await x.verify(""),null);
  assert.equal(x.count().requests,0);
});
