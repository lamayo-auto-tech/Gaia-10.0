import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,randomUUID} from "node:crypto";
import {
  GAIA_LICENSE_FORMAT,gaiaLicensePublicKeyFingerprint,
  signGaiaWindowsLicense,verifyGaiaWindowsLicense
} from "../../services/licensing/windows-signed-license.mjs";

const pair=generateKeyPairSync("ed25519");
const privateKeyPem=pair.privateKey.export({type:"pkcs8",format:"pem"});
const publicKeyPem=pair.publicKey.export({type:"spki",format:"pem"});
const pin=gaiaLicensePublicKeyFingerprint(publicKeyPem);
const deviceId="a".repeat(64),tenantId=randomUUID(),buyerId=randomUUID();
const now=Date.now(), start=new Date(now-60_000).toISOString();
function claims(overrides={}) {
  return {
    format:GAIA_LICENSE_FORMAT,environment:"test",
    audience:"gaia-windows",licenseId:randomUUID(),orderId:randomUUID(),
    invoiceId:"in_TEST1234567890",tenantId,buyerId,deviceId,
    planCode:"pro",issuedAt:start,activeFrom:start,
    activeUntil:new Date(now+30*24*3600*1000).toISOString(),
    ...overrides
  };
}
const trusted={trustedPublicKeyPem:publicKeyPem,expectedFingerprint:pin,
  deviceId,tenantId,buyerId,now,expectedEnvironment:"test"};

test("signed TEST licence verifies against a pinned Ed25519 public key",()=>{
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  assert.match(token,/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(
    Object.keys(verifyGaiaWindowsLicense(token,trusted)).sort(),
    ["expiresAt","invoiceId","licenseId","requiresOnlineRevocationCheck","tier","valid","premium","signedTier"].sort()
  );
  const r=verifyGaiaWindowsLicense(token,trusted);
  assert.equal(r.valid,true);
  assert.equal(r.tier,"free");
  assert.equal(r.signedTier,"pro");
  assert.equal(r.premium,false);
  assert.equal(r.requiresOnlineRevocationCheck,true);
});
test("stable desktop refuses TEST-issued licenses by default",()=>{
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  const {expectedEnvironment, ...stable}=trusted;
  assert.equal(expectedEnvironment,"test");
  const result=verifyGaiaWindowsLicense(token,stable);
  assert.equal(result.valid,false);
  assert.equal(result.tier,"free");
  assert.equal(result.reason,"LICENSE_ENVIRONMENT_MISMATCH");
});
test("a device/buyer/tenant mismatch never grants Premium",()=>{
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  for (const override of [
    {deviceId:"b".repeat(64)},
    {tenantId:randomUUID()},
    {buyerId:randomUUID()},
    {expectedFingerprint:"0".repeat(64)}
  ]){
    const r=verifyGaiaWindowsLicense(token,{...trusted,...override});
    assert.equal(r.valid,false);
    assert.equal(r.tier,"free");
  }
});
test("tampered signature, token, unexpected algorithm and unsigned claims fail",()=>{
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  const [a,b]=token.split(".");
  for(const altered of [a+"."+b.slice(0,-1)+"X",
    a+".",a+"."+b+".extra","invalid",a.slice(0,-1)+"X."+b]){
    const r=verifyGaiaWindowsLicense(altered,trusted);
    assert.equal(r.valid,false);
    assert.equal(r.tier,"free");
  }
});
test("expired licence fails closed without grace",()=>{
  const start=new Date(now-2*24*3600*1000).toISOString();
  const token=signGaiaWindowsLicense(
    claims({issuedAt:start,activeFrom:start,
      activeUntil:new Date(now-24*3600*1000).toISOString()}),{privateKeyPem});
  assert.equal(verifyGaiaWindowsLicense(token,trusted).valid,false);
});
test("refuse to sign live mode, free, overlong term and malformed device",()=>{
  for(const changes of [
    {environment:"live"}, {planCode:"free"}, {deviceId:"other"},
    {activeUntil:new Date(now+90*24*3600*1000).toISOString()},
    {audience:"web"}
  ]) {
    assert.throws(()=>signGaiaWindowsLicense(claims(changes),{privateKeyPem}));
  }
});
test("wrong cryptographic key never verifies the licence",()=>{
  const different=generateKeyPairSync("ed25519");
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  const otherPem=different.publicKey.export({type:"spki",format:"pem"});
  const verification=verifyGaiaWindowsLicense(token,{
    ...trusted,trustedPublicKeyPem:otherPem,
    expectedFingerprint:gaiaLicensePublicKeyFingerprint(otherPem)
  });
  assert.equal(verification.valid,false);
});
test("private key never required by Windows verifier",()=>{
  const token=signGaiaWindowsLicense(claims(),{privateKeyPem});
  const verified=verifyGaiaWindowsLicense(token,trusted);
  assert.equal(verified.valid,true);
  assert.equal(JSON.stringify(verified).includes("PRIVATE KEY"),false);
});
