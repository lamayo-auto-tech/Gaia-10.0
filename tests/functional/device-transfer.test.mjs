import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createDeviceTransferRequests} from "../../services/licensing/transfer-request.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174000";
const userId="123e4567-e89b-42d3-a456-426614174001";
const requestId="123e4567-e89b-42d3-a456-426614174003";
const fromDeviceId="a".repeat(64);
const toDeviceId="b".repeat(64);
const time=Date.UTC(2026,10,16,21,0,0);
const verified={
  verified:true,tenantMembershipVerified:true,role:"owner",mfaVerified:true,
  authMethod:"supabase_aal2_verified",mfaVerifiedAt:new Date(time-10000).toISOString(),
  tenantId,userId
};
const info={fromDeviceId,toDeviceId,reasonCode:"new_computer"};

function db({eligible=true,canCancel=true,duplicate=false}={}) {
  const statements=[];let audit=0,commits=0,rollbacks=0,connects=0;
  const state={get statements(){return statements;},get audits(){return audit;},
    get commits(){return commits;},get rollbacks(){return rollbacks;},
    get connects(){return connects;}};
  const pool={async connect(){connects++;return {
    async query(sql,args=[]) {
      statements.push({sql,args});
      if(sql==="BEGIN"||sql==="ROLLBACK"||sql==="COMMIT") {
        if(sql==="ROLLBACK")rollbacks++;
        if(sql==="COMMIT")commits++;
        return {rowCount:0};
      }
      if(sql.includes("SELECT b.device_id"))return {rowCount:eligible?1:0,rows:eligible?[{device_id:fromDeviceId}]:[]};
      if(sql.includes("SELECT r.request_id"))return {rowCount:canCancel?1:0,rows:[]};
      if(sql.includes("INSERT INTO gaia_licensing.wallet_device_transfer_requests")) {
        if(duplicate)throw new Error("unique violation");
        return {rowCount:1,rows:[{request_id:args[0]}]};
      }
      if(sql.includes("UPDATE gaia_licensing.wallet_device_transfer_requests"))
        return {rowCount:canCancel?1:0,rows:[]};
      if(sql.includes("INSERT INTO gaia_licensing.wallet_device_transfer_audit")) {
        audit++;return {rowCount:1,rows:[]};
      }
      throw Error("Unexpected query: "+sql);
    },
    release(){}
  }}};
  return {pool,state};
}
test("transfer cannot be requested without a fresh independently verified AAL2",async()=>{
  const {pool,state}=db();
  const requests=createDeviceTransferRequests({pool,now:()=>time});
  for(const identity of [
    {...verified,mfaVerified:false},
    {...verified,authMethod:"password"},
    {...verified,role:"billing_admin"},
    {...verified,mfaVerifiedAt:new Date(time-6*60000).toISOString()},
    {...verified,mfaVerifiedAt:new Date(time+60000).toISOString()},
    {...verified,tenantMembershipVerified:false}
  ])await assert.rejects(requests.request({identity,...info}),/STEP_UP_REQUIRED/);
  assert.equal(state.connects,0);
});
test("transfer must reference distinct valid devices and a predefined reason",async()=>{
  const {pool,state}=db();
  const requests=createDeviceTransferRequests({pool,now:()=>time});
  for(const patch of [{toDeviceId:fromDeviceId},{toDeviceId:"bad-id"},{reasonCode:"because"}])
    await assert.rejects(requests.request({identity:verified,...info,...patch}),/INVALID_REQUEST/);
  assert.equal(state.connects,0);
});
test("transfer request is recorded with immutable audit, without replacing a binding",async()=>{
  const {pool,state}=db();
  const requests=createDeviceTransferRequests({pool,now:()=>time});
  const result=await requests.request({identity:verified,...info});
  assert.equal(result.status,"requested");
  assert.equal(result.licenseMoved,false);
  assert.equal(result.hardwareAttestationVerified,false);
  assert.equal(result.requiresManualReview,true);
  assert.equal(state.commits,1);assert.equal(state.rollbacks,0);
  assert.equal(state.audits,1);
  const owned=state.statements.find(x=>x.sql.includes("SELECT b.device_id"));
  assert.ok(owned.sql.includes("m.role='owner' AND m.state='active'"));
  assert.ok(owned.sql.includes("o.status='paid'"));
  assert.ok(owned.sql.includes("k.revoked_at IS NULL"));
  assert.ok(owned.sql.includes("FOR UPDATE OF b,k,m"));
  assert.equal(state.statements.some(x=>/UPDATE gaia_licensing\.wallet_device_(keys|bindings)/.test(x.sql)),false);
  assert.equal(state.statements.some(x=>x.sql.includes("UPDATE gaia_licensing.wallet_orders")),false);
});
test("unknown or revoked source is rejected before request or audit write",async()=>{
  const {pool,state}=db({eligible:false});
  await assert.rejects(createDeviceTransferRequests({pool,now:()=>time})
    .request({identity:verified,...info}),/NOT_ELIGIBLE/);
  assert.equal(state.rollbacks,1);assert.equal(state.audits,0);
  assert.ok(!state.statements.some(x=>x.sql.includes("INSERT INTO gaia_licensing.wallet_device_transfer_requests")));
});
test("database conflict rolls back and does not write an audit entry",async()=>{
  const {pool,state}=db({duplicate:true});
  await assert.rejects(createDeviceTransferRequests({pool,now:()=>time})
    .request({identity:verified,...info}),/unique violation/);
  assert.equal(state.commits,0);assert.equal(state.rollbacks,1);assert.equal(state.audits,0);
});
test("owner can cancel own pending request without revoking a device",async()=>{
  const {pool,state}=db();
  const result=await createDeviceTransferRequests({pool,now:()=>time})
    .cancel({identity:verified,requestId});
  assert.equal(result.status,"cancelled");assert.equal(result.licenseMoved,false);
  assert.equal(state.audits,1);assert.equal(state.commits,1);
  assert.equal(state.statements.some(x=>x.sql.includes("wallet_device_bindings")&&!x.sql.includes("transfer")),false);
});
test("unavailable request cannot be cancelled, no change or audit is committed",async()=>{
  const {pool,state}=db({canCancel:false});
  await assert.rejects(createDeviceTransferRequests({pool,now:()=>time})
    .cancel({identity:verified,requestId}),/CANNOT_CANCEL/);
  assert.equal(state.commits,0);assert.equal(state.rollbacks,1);assert.equal(state.audits,0);
});
test("transfer schema does not grant client write privileges or auto-approve a transfer",()=>{
  const sql=readFileSync(new URL("../../services/licensing/migrations/20261116_device_transfer_requests.sql",import.meta.url),"utf8");
  assert.match(sql,/wallet_transfer_one_active_request_per_tenant/);
  assert.match(sql,/wallet_device_transfer_audit/);
  assert.match(sql,/wallet_device_transfer_requests ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/wallet_device_transfer_audit ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/FROM PUBLIC,anon,authenticated/);
  assert.doesNotMatch(sql,/ON DELETE CASCADE/);
});
