import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign,verify} from "node:crypto";
import {readFileSync} from "node:fs";
import {createWindowsTpmDevice,windowsDeviceMessage} from "../../desktop/tpm-device.mjs";
import {deviceChallengeMessage} from "../../services/licensing/device-proof.mjs";

const tenantId="123e4567-e89b-42d3-a456-426614174000";
const referenceId="123e4567-e89b-42d3-a456-426614174002";
const challenge={
  version:"gaia-device-p256-v1",
  challengeId:"123e4567-e89b-42d3-a456-426614174003",
  expiresAt:"2026-11-16T20:30:00.000Z",
  nonce:"A".repeat(43)
};
const keypair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const spki=keypair.publicKey.export({format:"der",type:"spki"});
const publicKeySpki=spki.toString("base64");
const deviceId=createHash("sha256").update(spki).digest("hex");

test("Windows message exactly matches server's domain-separated canonical payload",()=>{
  const client=windowsDeviceMessage({challenge,tenantId,referenceId,deviceId});
  const server=deviceChallengeMessage({
    challengeId:challenge.challengeId,tenantId,referenceId,deviceId,
    nonce:challenge.nonce,expiresAt:new Date(challenge.expiresAt)
  });
  assert.deepEqual(client,server);
  assert.equal(client.toString("utf8").split("\n").length,7);
});
test("Windows TPM adapter never falls back to a non-Windows software key",()=>{
  assert.throws(()=>createWindowsTpmDevice({platform:"linux"}),/WINDOWS_REQUIRED/);
  const script=readFileSync(new URL("../../desktop/tpm-signer.ps1",import.meta.url),"utf8");
  assert.match(script,/Microsoft Platform Crypto Provider/);
  assert.match(script,/CngExportPolicies\.None/);
  assert.match(script,/CngKeyCreationOptions\.None/);
  assert.match(script,/CngKeyBlobFormat\.EccPublicBlob/);
  assert.doesNotMatch(script,/MicrosoftSoftwareKeyStorageProvider/);
  assert.doesNotMatch(script,/EccPrivateBlob|ExportPkcs8PrivateKey/);
  assert.match(script,/hardwareAttested=\$false/);
  const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
  assert.match(build,/candidateBuild\) \{[\s\S]*desktop\/tpm-signer\.ps1/);
});
test("mocked Windows TPM command returns SPKI fingerprint and signed challenge",async()=>{
  const messages=[];
  const actions=[];
  async function run(exe,args,opts) {
    assert.equal(exe,"powershell.exe");
    assert.ok(opts.windowsHide);
    assert.ok(opts.timeout<=30000);
    const index=args.indexOf("-Action");
    const action=args[index+1];
    actions.push(action);
    if(action==="public" || action==="ensure")
      return {stdout:JSON.stringify({publicKeySpki,provider:"Microsoft Platform Crypto Provider",
        hardwareAttested:false})};
    if(action==="sign"){
      const message=Buffer.from(args[args.indexOf("-MessageBase64")+1],"base64");
      messages.push(message);
      return {stdout:JSON.stringify({
        signature:sign("sha256",message,{key:keypair.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url"),
        provider:"Microsoft Platform Crypto Provider",hardwareAttested:false
      })};
    }
    throw Error("unknown mocked command");
  }
  const device=createWindowsTpmDevice({platform:"win32",run});
  const pub=await device.ensureKey();
  assert.equal(pub.deviceId,deviceId);
  assert.equal(pub.publicKeySpki,publicKeySpki);
  assert.equal(pub.hardwareAttested,false);
  const proof=await device.signChallenge({challenge,tenantId,referenceId,deviceId});
  assert.equal(proof.challengeId,challenge.challengeId);
  assert.equal(proof.signature.length,86);
  assert.equal(verify("sha256",messages[0],{key:keypair.publicKey,dsaEncoding:"ieee-p1363"},
    Buffer.from(proof.signature,"base64url")),true);
  assert.deepEqual(actions,["ensure","sign"]);
});
test("malformed challenge, provider substitution and fake attestation are rejected",async()=>{
  const bad=createWindowsTpmDevice({platform:"win32",run:async()=>({
    stdout:JSON.stringify({provider:"Microsoft Software Key Storage Provider",
      publicKeySpki,hardwareAttested:false})
  })});
  await assert.rejects(bad.ensureKey(),/UNEXPECTED_PROVIDER/);
  const fakeAttested=createWindowsTpmDevice({platform:"win32",run:async()=>({
    stdout:JSON.stringify({provider:"Microsoft Platform Crypto Provider",
      publicKeySpki,hardwareAttested:true})
  })});
  await assert.rejects(fakeAttested.ensureKey(),/UNEXPECTED_PROVIDER/);
  const run=async()=>{throw Error("should not execute PowerShell");};
  const device=createWindowsTpmDevice({platform:"win32",run});
  await assert.rejects(device.signChallenge({
    challenge:{...challenge,expiresAt:"tampered"},tenantId,referenceId,deviceId
  }),/CHALLENGE_INVALID/);
});
test("PowerShell errors are masked, private key blobs never enter UI",async()=>{
  const device=createWindowsTpmDevice({platform:"win32",run:async()=>{
    throw Error("secret environment and platform errors");
  }});
  await assert.rejects(device.ensureKey(),e=>e.message==="GAIA_TPM_OPERATION_UNAVAILABLE");
});
