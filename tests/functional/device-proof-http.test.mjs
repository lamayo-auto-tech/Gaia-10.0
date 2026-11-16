import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {createLicensingServer} from "../../services/licensing/service.mjs";

const identity={
  verified:true,tenantMembershipVerified:true,
  tenantId:"123e4567-e89b-42d3-a456-426614174000",
  userId:"123e4567-e89b-42d3-a456-426614174001"
};
const referenceId="123e4567-e89b-42d3-a456-426614174002";
const deviceId="a".repeat(64);
const input={referenceId,deviceId};
const expected={
  version:"gaia-device-p256-v1",
  challengeId:"123e4567-e89b-42d3-a456-426614174003",
  nonce:"Z".repeat(43),
  expiresAt:"2026-11-16T23:59:59.000Z"
};

async function withSandbox(dependencies,action) {
  const server=createLicensingServer({
    store:{},picpay:{},signingPrivateKey:"development-key-only",
    adminSecret:"a".repeat(64),webhookSecret:"b".repeat(48),
    ...dependencies
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const address=server.address();
  try {
    const request=async(body=input,authorization="Bearer example-buyer")=>{
      const res=await fetch("http://127.0.0.1:"+address.port+"/v1/wallet/device/challenge",{
        method:"POST",signal:AbortSignal.timeout(3000),
        headers:{"content-type":"application/json",authorization},
        body:JSON.stringify(body)
      });
      return {status:res.status,headers:res.headers,payload:await res.json()};
    };
    await action(request);
  } finally {
    await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  }
}
test("disabled device challenge never verifies identity or consumes a nonce",async()=>{
  let verificationCalls=0;
  await withSandbox({verifyBuyer:async()=>{verificationCalls++;return identity;}},async request=>{
    const r=await request();
    assert.equal(r.status,503);
    assert.equal(r.payload.code,"WALLET_DEVICE_CHALLENGE_DISABLED");
    assert.equal(r.headers.get("cache-control"),"no-store");
    assert.equal(verificationCalls,0);
  });
});
test("device challenge requires independently verified commerce identity",async()=>{
  let challenges=0;
  await withSandbox({
    verifyBuyer:async token=>token==="approved-token"?identity:null,
    walletDeviceProof:{async issueChallenge(){challenges++;return expected;}}
  },async request=>{
    const denied=await request(input,"Bearer incorrect");
    assert.equal(denied.status,403);
    assert.equal(denied.payload.code,"BUYER_NOT_AUTHENTICATED");
    assert.equal(challenges,0);
    const okay=await request(input,"Bearer approved-token");
    assert.equal(okay.status,201);
    assert.deepEqual(okay.payload,expected);
    assert.equal(challenges,1);
  });
});
test("device challenge rejects mismatched inputs before touching storage",async()=>{
  let challenges=0;
  await withSandbox({
    verifyBuyer:async()=>identity,
    walletDeviceProof:{async issueChallenge(){challenges++;return expected;}}
  },async request=>{
    const bad=await request({...input,deviceId:"copyable-device-id"});
    assert.equal(bad.status,422);
    assert.equal(bad.payload.code,"INVALID_INPUT");
    assert.equal(challenges,0);
  });
});
test("unenrolled devices and unpaid orders are concealed, never auto-enrolled",async()=>{
  await withSandbox({
    verifyBuyer:async()=>identity,
    walletDeviceProof:{async issueChallenge(){
      throw Error("some order or hardware enrollment is missing");
    }}
  },async request=>{
    const denied=await request();
    assert.equal(denied.status,403);
    assert.equal(denied.payload.code,"DEVICE_CHALLENGE_NOT_AVAILABLE");
    assert.equal(JSON.stringify(denied.payload).includes("hardware enrollment"),false);
  });
});
test("paid license cannot be wired without independent device flag and proof verifier",()=>{
  const src=readFileSync(new URL("../../services/licensing/start.mjs",import.meta.url),"utf8");
  assert.match(src,/GAIA_WALLET_DEVICE_CHALLENGE_ENABLED/);
  assert.match(src,/if\(!walletDeviceProof\)\s*throw new Error\("WALLET_DEVICE_PROOF_GATE_REQUIRED"\)/);
  assert.match(src,/verifyDevicePossession:\(\{identity,referenceId,deviceId,proof\}\)=>/);
  assert.match(src,/walletDeviceProof\.verifyAndConsume/);
});
