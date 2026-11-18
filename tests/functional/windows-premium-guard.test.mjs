import test from "node:test";
import assert from "node:assert/strict";
import {windowsPremiumGuard} from "../../services/licensing/windows-premium-guard.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174003";
const userId="123e4567-e89b-42d3-a456-426614174004";
const identity={verified:true,tenantMembershipVerified:true,tenantId,userId};
const deviceId="a".repeat(64);
function db({rows=[],fail=false}={}){
  const calls=[];
  return {calls,pool:{
    async query(sql,args){
      calls.push({sql,args});
      if(fail)throw Error("database unavailable");
      return {rowCount:rows.length,rows};
    }
  }};
}
test("disabled guard never uses paid ledger and returns Free",async()=>{
  const a=db({rows:[{plan_code:"pro",active_until:new Date(Date.now()+99999999)}]});
  const s=windowsPremiumGuard(a.pool);
  assert.deepEqual(await s.access({identity,deviceId}),
    {tier:"free",premium:false,licenseTokenIssued:false});
  assert.equal(a.calls.length,0);
});
test("server verifies provider, receipt, active device and consumed signed challenge",async()=>{
  const a=db({rows:[{plan_code:"studio",active_until:new Date(Date.now()+7200000)}]});
  const s=windowsPremiumGuard(a.pool,{enabled:true});
  const r=await s.access({identity,deviceId});
  assert.equal(r.premium,true);
  assert.equal(r.tier,"studio");
  assert.equal(r.licenseTokenIssued,false);
  assert.deepEqual(a.calls[0].args,[tenantId,userId,deviceId]);
  for(const fragment of [
    "r.state='settled'","r.refunded_minor=0",
    "o.environment='test'","e.state='active'",
    "k.hardware_attestation_verified_at IS NOT NULL",
    "k.revoked_at IS NULL","c.consumed_at IS NOT NULL",
    "legacy.tenant_id IS NULL","b.device_id=e.device_id"
  ])assert.ok(a.calls[0].sql.includes(fragment),fragment);
});
test("expired, revoked, missing or unavailable provider records cannot grant premium",async()=>{
  for(const options of [
    {rows:[]},
    {rows:[{plan_code:"pro",active_until:new Date(Date.now()-10000)}]},
    {rows:[{plan_code:"unknown",active_until:new Date(Date.now()+90000)}]},
    {fail:true}
  ]){
    const a=db(options),s=windowsPremiumGuard(a.pool,{enabled:true});
    assert.deepEqual(await s.access({identity,deviceId}),
      {tier:"free",premium:false,licenseTokenIssued:false});
  }
});
test("a client-supplied verified flag is not sufficient without identity inputs",async()=>{
  const a=db(),s=windowsPremiumGuard(a.pool,{enabled:true});
  for(const wrong of [
    {verified:true,tenantMembershipVerified:false,tenantId,userId},
    {verified:false,tenantMembershipVerified:true,tenantId,userId},
    {verified:true,tenantMembershipVerified:true,tenantId:"bad",userId}
  ])await assert.rejects(s.access({identity:wrong,deviceId}),/UNVERIFIED_IDENTITY/);
  assert.equal(a.calls.length,0);
});
