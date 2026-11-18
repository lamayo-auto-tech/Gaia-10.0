import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {windowsPremiumDeviceProof} from "../../services/licensing/windows-premium-device.mjs";
import {deviceChallengeMessage} from "../../services/licensing/device-proof.mjs";

const orderId="123e4567-e89b-42d3-a456-426614174002";
const tenantId="123e4567-e89b-42d3-a456-426614174003";
const userId="123e4567-e89b-42d3-a456-426614174004";
const identity={verified:true,tenantMembershipVerified:true,tenantId,userId};
const pair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const raw=pair.publicKey.export({format:"der",type:"spki"});
const spki=raw.toString("base64");
const deviceId=createHash("sha256").update(raw).digest("hex");

function fakeDb({enrolled=true,replay=false,badKey=false,ledgerConflict=false}={}){
  const state={challenge:null,consumed:replay,events:[],commits:0,rollbacks:0,releases:0,activations:0};
  const query=async(sql,args=[])=>{
    state.events.push(sql);
    if(sql.includes("INSERT INTO gaia_licensing.windows_provider_device_challenges")){
      if(!enrolled)return {rowCount:0,rows:[]};
      const expires_at=new Date(Date.now()+120000);
      state.challenge={challengeId:args[0],orderId:args[1],deviceId:args[2],
        nonce:args[3],tenantId:args[4],userId:args[5],expires_at};
      return {rowCount:1,rows:[{expires_at}]};
    }
    if(sql.includes("SELECT c.nonce,c.expires_at")){
      const c=state.challenge;
      if(!c||state.consumed||c.challengeId!==args[0]||
         c.orderId!==args[1]||c.tenantId!==args[2]||
         c.userId!==args[3]||c.deviceId!==args[4])
        return {rowCount:0,rows:[]};
      return {rowCount:1,rows:[{nonce:c.nonce,expires_at:c.expires_at,
        public_key_spki:badKey?Buffer.alloc(100).toString("base64"):spki,
        receipt_id:"22",plan_code:"starter"}]};
    }
    if(sql.includes("SET consumed_at=now()")){
      if(state.consumed)return {rowCount:0,rows:[]};
      state.consumed=true;
      return {rowCount:1,rows:[{challenge_id:args[0]}]};
    }
    if(sql.includes("INSERT INTO gaia_licensing.windows_provider_entitlements")){
      if(ledgerConflict)return {rowCount:0,rows:[]};
      state.activations++;
      return {rowCount:1,rows:[{active_until:new Date(Date.now()+2592000000)}]};
    }
    if(sql==="COMMIT"){state.commits++;return {rowCount:0};}
    if(sql==="ROLLBACK"){state.rollbacks++;state.consumed=false;return {rowCount:0};}
    return {rowCount:0,rows:[]};
  };
  const pool={query,connect:async()=>({query,release(){state.releases++;}})};
  return {pool,state};
}
function signed(challenge,{privateKey=pair.privateKey,order=orderId,device=deviceId}={}){
  const msg=deviceChallengeMessage({
    challengeId:challenge.challengeId,nonce:challenge.nonce,
    expiresAt:new Date(challenge.expiresAt),
    tenantId,referenceId:order,deviceId:device
  });
  return {challengeId:challenge.challengeId,signature:sign("sha256",msg,
    {key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url")};
}
test("default-disabled premium cannot create a challenge or ledger record",async()=>{
  const a=fakeDb(),service=windowsPremiumDeviceProof({pool:a.pool});
  await assert.rejects(service.issueChallenge({identity,orderId,deviceId}),
    /STAGING_DISABLED/);
  assert.equal(a.state.events.length,0);
});
test("only a pre-enrolled, paid device can request a signed challenge",async()=>{
  const no=fakeDb({enrolled:false});
  await assert.rejects(windowsPremiumDeviceProof({pool:no.pool,enabled:true})
    .issueChallenge({identity,orderId,deviceId}),/NOT_ENROLLED_OR_UNPAID/);
  assert.match(no.state.events[0],/r\.state='settled'/);
  assert.match(no.state.events[0],/hardware_attestation_verified_at IS NOT NULL/);
  assert.match(no.state.events[0],/legacy\.tenant_id IS NULL/);
});
test("genuine P-256 device proof activates only staging ledger, not license token",async()=>{
  const a=fakeDb(),service=windowsPremiumDeviceProof({pool:a.pool,enabled:true});
  const challenge=await service.issueChallenge({identity,orderId,deviceId});
  assert.match(challenge.nonce,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(challenge.licenseIssued,false);
  const activated=await service.verifyAndActivate({
    identity,orderId,deviceId,proof:signed(challenge)
  });
  assert.deepEqual(activated,{ledgerActive:true,licenseTokenIssued:false});
  assert.equal(a.state.commits,1);
  assert.equal(a.state.activations,1);
  assert.equal(a.state.releases,1);
  assert.match(a.state.events.find(x=>x.includes("INSERT INTO gaia_licensing.windows_provider_entitlements")),
    /source_order_id=EXCLUDED.source_order_id/);
});
test("replay, false signature and different device are refused",async()=>{
  const a=fakeDb(),service=windowsPremiumDeviceProof({pool:a.pool,enabled:true});
  const challenge=await service.issueChallenge({identity,orderId,deviceId});
  const wrong=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const rejected=await service.verifyAndActivate({
    identity,orderId,deviceId,proof:signed(challenge,{privateKey:wrong.privateKey})
  });
  assert.equal(rejected,false);
  assert.equal(a.state.activations,0);
  const success=await service.verifyAndActivate({
    identity,orderId,deviceId,proof:signed(challenge)
  });
  assert.equal(success.ledgerActive,true);
  const again=await service.verifyAndActivate({
    identity,orderId,deviceId,proof:signed(challenge)
  });
  assert.equal(again,false);
  assert.equal(a.state.activations,1);
  const foreign=await service.verifyAndActivate({
    identity,orderId,deviceId:"f".repeat(64),proof:signed(challenge)
  });
  assert.equal(foreign,false);
});
test("key/SPKI mismatch and entitlement conflict fail closed, without commit",async()=>{
  for(const opts of [{badKey:true},{ledgerConflict:true}]){
    const a=fakeDb(opts),service=windowsPremiumDeviceProof({pool:a.pool,enabled:true});
    const challenge=await service.issueChallenge({identity,orderId,deviceId});
    const result=await service.verifyAndActivate({
      identity,orderId,deviceId,proof:signed(challenge)
    });
    assert.equal(result,false);
    assert.equal(a.state.commits,0);
    assert.equal(a.state.rollbacks,1);
  }
});
