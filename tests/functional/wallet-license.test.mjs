import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { createWalletLicenseIssuer } from "../../services/licensing/wallet-license.mjs";
import { verifyLicense } from "../../services/licensing/crypto.mjs";

const id="123e4567-e89b-42d3-a456-426614174000";
const uid="123e4567-e89b-42d3-a456-426614174001";
const order="123e4567-e89b-42d3-a456-426614174002";
const device="a".repeat(64);
const deviceProof={challengeId:order,signature:"A".repeat(86)};
const keys=generateKeyPairSync("ed25519");
const privateKey=keys.privateKey.export({type:"pkcs8",format:"pem"});
const publicKey=keys.publicKey.export({type:"spki",format:"pem"});
const identity={verified:true,tenantMembershipVerified:true,tenantId:id,userId:uid};
test("issuer refuses identity not independently verified",async()=>{
  let calls=0;
  const issuer=createWalletLicenseIssuer({store:{async bindPaidWalletDevice(){calls++;return null;}},signingPrivateKey:privateKey,verifyDevicePossession:async()=>true});
  await assert.rejects(issuer.issue({identity:{...identity,verified:false},referenceId:order,deviceId:device,deviceProof}),/IDENTITY/);
  assert.equal(calls,0);
});
test("issuer refuses pending or unverified paid order",async()=>{
  const issuer=createWalletLicenseIssuer({store:{async bindPaidWalletDevice(){return null;}},signingPrivateKey:privateKey,verifyDevicePossession:async()=>true});
  await assert.rejects(issuer.issue({identity,referenceId:order,deviceId:device,deviceProof}),/NOT_VERIFIED/);
});
test("paid device binding cannot begin without a signed challenge",async()=>{
  let calls=0;
  const issuer=createWalletLicenseIssuer({
    store:{async bindPaidWalletDevice(){calls++;return null;}},
    signingPrivateKey:privateKey,
    verifyDevicePossession:async()=>{calls++;return true;}
  });
  await assert.rejects(issuer.issue({identity,referenceId:order,deviceId:device}),/DEVICE_PROOF_REQUIRED/);
  assert.equal(calls,0);
});
test("issuer fails closed when device possession proof verifier is absent",()=>{
  assert.throws(()=>createWalletLicenseIssuer({
    store:{async bindPaidWalletDevice(){return null;}},
    signingPrivateKey:privateKey
  }),/NOT_CONFIGURED/);
});
test("paid license cannot bind device without cryptographic possession verification",async()=>{
  let calls=0;
  const issuer=createWalletLicenseIssuer({
    store:{async bindPaidWalletDevice(){calls++;return {plan_code:"pro",billing_period_end:new Date("2026-12-16")};}},
    signingPrivateKey:privateKey,
    verifyDevicePossession:async()=>false
  });
  await assert.rejects(issuer.issue({identity,referenceId:order,deviceId:device,deviceProof}),/DEVICE_POSSESSION_NOT_VERIFIED/);
  assert.equal(calls,0);
});
test("verified order signs device-bound short-lived Ed25519 license",async()=>{
  const nowMs=Date.UTC(2026,10,16,12);
  const store={async bindPaidWalletDevice({tenantId,buyerId,referenceId,deviceId}){
    assert.equal(tenantId,id);assert.equal(buyerId,uid);
    assert.equal(referenceId,order);assert.equal(deviceId,device);
    return {plan_code:"pro",billing_period_end:new Date(nowMs+30*86400000)};
  }};
  const issuer=createWalletLicenseIssuer({store,signingPrivateKey:privateKey,verifyDevicePossession:async()=>true,now:()=>nowMs});
  const result=await issuer.issue({identity,referenceId:order,deviceId:device,deviceProof});
  assert.equal(result.plan,"pro");
  assert.equal(verifyLicense(result.token,{publicKeyPem:publicKey,deviceId:device,now:Math.floor(nowMs/1000)}).plan,"pro");
  assert.equal(verifyLicense(result.token,{publicKeyPem:publicKey,deviceId:"b".repeat(64),now:Math.floor(nowMs/1000)}),null);
});
