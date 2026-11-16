import test from "node:test";
import assert from "node:assert/strict";
import {createCommerceEnrollment} from "../../services/licensing/commerce-enroll.mjs";

const uid="123e4567-e89b-42d3-a456-426614174001";
const tenant="123e4567-e89b-42d3-a456-426614174000";
const config=(userOverrides={},existing=[])=>{
  const queries=[],row={id:uid,email:"verified@example.test",email_confirmed_at:"2026-11-16T12:00:00Z",...userOverrides};
  const client={
    query:async(sql,args)=>{
      queries.push({sql,args});
      if(sql.includes("SELECT tenant_id,role"))return {rowCount:existing.length,rows:existing};
      return {rowCount:1,rows:[]};
    },release:()=>{}
  };
  const pool={connect:async()=>client};
  const fetchImpl=async()=>new Response(JSON.stringify(row),{status:200});
  return {
    queries,
    enroll:createCommerceEnrollment({
      supabaseUrl:"https://test.supabase.co/",
      publishableKey:"sb_publishable_test_only",
      pool,fetchImpl
    })
  };
};
test("unconfirmed account cannot provision a paid workspace",async()=>{
  const x=config({email_confirmed_at:null});
  await assert.rejects(x.enroll("x".repeat(80)),/EMAIL_NOT_CONFIRMED/);
  assert.equal(x.queries.length,0);
});
test("first confirmed account creates exactly one owner membership",async()=>{
  const x=config();
  const result=await x.enroll("x".repeat(80));
  assert.equal(result.created,true);assert.equal(result.role,"owner");
  const insert=x.queries.find(q=>q.sql.includes("INSERT INTO"));
  assert.ok(insert);
  assert.equal(insert.args[0],uid);
  assert.notEqual(insert.args[1],uid);
});
test("existing membership is not duplicated",async()=>{
  const x=config({},[{tenant_id:tenant,role:"owner",provisioned_by:"self_signup"}]);
  const result=await x.enroll("x".repeat(80));
  assert.equal(result.created,false);assert.equal(result.tenantId,tenant);
  assert.equal(x.queries.some(q=>q.sql.includes("INSERT INTO")),false);
});
test("ambiguous memberships fail closed",async()=>{
  const x=config({},[{tenant_id:tenant,role:"owner"},{tenant_id:"123e4567-e89b-42d3-a456-426614174002",role:"owner"}]);
  await assert.rejects(x.enroll("x".repeat(80)),/AMBIGUOUS/);
});
