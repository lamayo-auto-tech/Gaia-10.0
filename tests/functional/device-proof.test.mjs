import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {readFileSync} from "node:fs";
import {createWalletDeviceProof,deviceChallengeMessage,DEVICE_PROOF_VERSION}
  from "../../services/licensing/device-proof.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174000";
const userId="123e4567-e89b-42d3-a456-426614174001";
const referenceId="123e4567-e89b-42d3-a456-426614174002";
const identity={verified:true,tenantMembershipVerified:true,tenantId,userId};
const keys=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const spkiBytes=keys.publicKey.export({format:"der",type:"spki"});
const spki=spkiBytes.toString("base64");
const deviceId=createHash("sha256").update(spkiBytes).digest("hex");

function mockDatabase({enrolled=true,expired=false}={}) {
  const state={row:null,consumed:false,queries:[],rollbacks:0,commits:0,released:0};
  const pool={
    async query(sql,args) {
      state.queries.push(sql);
      if(!sql.includes("INSERT INTO gaia_licensing.wallet_device_challenges"))
        throw new Error("unexpected issuing SQL");
      if(!enrolled)return {rowCount:0,rows:[]};
      const expiresAt=new Date(Date.now()+(expired?-10000:180000));
      state.row={challengeId:args[0],referenceId:args[1],deviceId:args[2],
        nonce:args[3],tenantId:args[4],userId:args[5],expiresAt};
      return {rowCount:1,rows:[{expires_at:expiresAt}]};
    },
    async connect() {
      return {
        async query(sql,args) {
          state.queries.push(sql);
          if(sql==="BEGIN")return {rowCount:0,rows:[]};
          if(sql==="COMMIT"){state.commits++;return {rowCount:0,rows:[]};}
          if(sql==="ROLLBACK"){state.rollbacks++;return {rowCount:0,rows:[]};}
          if(sql.includes("SELECT c.nonce,c.expires_at")) {
            const r=state.row;
            const ok=!!r && !state.consumed && r.expiresAt>Date.now() &&
              args[0]===r.challengeId&&args[1]===r.tenantId&&
              args[2]===r.referenceId&&args[3]===r.deviceId&&args[4]===r.userId;
            return ok?{rowCount:1,rows:[{
              nonce:r.nonce,expires_at:r.expiresAt,public_key_spki:spki
            }]}:{rowCount:0,rows:[]};
          }
          if(sql.includes("SET consumed_at=now()")){
            if(state.consumed)return {rowCount:0,rows:[]};
            state.consumed=true;
            return {rowCount:1,rows:[{challenge_id:args[0]}]};
          }
          throw new Error("unrecognized SQL");
        },
        release(){state.released++;}
      };
    }
  };
  return {state,service:createWalletDeviceProof({pool})};
}
function proofFor(challenge,{privateKey=keys.privateKey,device=deviceId,tenant=tenantId}={}) {
  const payload=deviceChallengeMessage({
    challengeId:challenge.challengeId,nonce:challenge.nonce,
    expiresAt:new Date(challenge.expiresAt),tenantId:tenant,
    referenceId,deviceId:device
  });
  return {challengeId:challenge.challengeId,
    signature:sign("sha256",payload,{key:privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url")};
}

test("device challenge is generated only for a verified enrolled paid buyer",async()=>{
  const noKey=mockDatabase({enrolled:false});
  await assert.rejects(noKey.service.issueChallenge({identity,referenceId,deviceId}),/NOT_ENROLLED_OR_PAID/);
  assert.match(noKey.state.queries[0],/o.status='paid'/);
  assert.match(noKey.state.queries[0],/hardware_attestation_verified_at IS NOT NULL/);
  await assert.rejects(noKey.service.issueChallenge({identity:{...identity,verified:false},referenceId,deviceId}),/IDENTITY/);
});
test("real ECDSA P-256 signature is consumed exactly once",async()=>{
  const {state,service}=mockDatabase();
  const challenge=await service.issueChallenge({identity,referenceId,deviceId});
  assert.equal(challenge.version,DEVICE_PROOF_VERSION);
  assert.match(challenge.nonce,/^[A-Za-z0-9_-]{43}$/);
  const proof=proofFor(challenge);
  assert.equal(await service.verifyAndConsume({identity,referenceId,deviceId,proof}),true);
  assert.equal(state.commits,1);
  assert.equal(state.consumed,true);
  assert.ok(state.queries.some(sql=>sql.includes("FOR UPDATE OF c,k,o")),
    "nonce, attested key and paid order must be locked together");
  assert.equal(await service.verifyAndConsume({identity,referenceId,deviceId,proof}),false);
  assert.equal(state.commits,1);
  assert.equal(state.released,2);
  assert.match(state.queries.find(x=>x.includes("SET consumed_at=now()")),/consumed_at IS NULL/);
});
test("copied device ID and mismatched key cannot verify signed challenge",async()=>{
  const {state,service}=mockDatabase();
  const challenge=await service.issueChallenge({identity,referenceId,deviceId});
  const other=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  const wrongProof=proofFor(challenge,{privateKey:other.privateKey});
  assert.equal(await service.verifyAndConsume({identity,referenceId,deviceId,proof:wrongProof}),false);
  assert.equal(state.consumed,false);
  const mismatch={...proofFor(challenge),signature:"a".repeat(86)};
  assert.equal(await service.verifyAndConsume({identity,referenceId,deviceId,proof:mismatch}),false);
  assert.equal(state.consumed,false);
});
test("server binds device ID to SHA-256 of its enrolled SPKI",async()=>{
  const {state,service}=mockDatabase();
  const challenge=await service.issueChallenge({identity,referenceId,deviceId});
  const copy={...state.row,deviceId:"f".repeat(64)};
  state.row=copy;
  // Both the database reference and proof must match: arbitrary copied hashes
  // cannot claim the enrolled signing key's identity.
  const forgedProof=proofFor(challenge,{device:"f".repeat(64)});
  assert.equal(await service.verifyAndConsume({
    identity,referenceId,deviceId:"f".repeat(64),proof:forgedProof
  }),false);
  assert.equal(state.consumed,false);
});
test("expired challenge is rejected and does not issue a license",async()=>{
  const {state,service}=mockDatabase({expired:true});
  const challenge=await service.issueChallenge({identity,referenceId,deviceId});
  assert.equal(await service.verifyAndConsume({
    identity,referenceId,deviceId,proof:proofFor(challenge)
  }),false);
  assert.equal(state.commits,0);
});
test("private database migration cannot expose device keys to public roles",()=>{
  const sql=readFileSync(new URL("../../services/licensing/migrations/20261116_device_challenge_v1.sql",import.meta.url),"utf8");
  assert.match(sql,/hardware_attestation_verified_at timestamptz NOT NULL/);
  assert.match(sql,/FOREIGN KEY\(tenant_id,device_id\)/);
  assert.match(sql,/wallet_device_keys ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/wallet_device_challenges ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/FROM PUBLIC,anon,authenticated/);
});
