import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,randomUUID} from "node:crypto";
import {GAIA_LICENSE_FORMAT,signGaiaWindowsLicense,
  gaiaLicensePublicKeyFingerprint} from "../../services/licensing/windows-signed-license.mjs";
import {gaiaStripeTestLicenseGuard} from "../../services/licensing/windows-stripe-license-guard.mjs";
import {stripeWindowsSignedLicensing} from "../../services/licensing/windows-stripe-license-issuer.mjs";

const pair=generateKeyPairSync("ed25519");
const privateKeyPem=pair.privateKey.export({type:"pkcs8",format:"pem"});
const trustedPublicKeyPem=pair.publicKey.export({type:"spki",format:"pem"});
const expectedFingerprint=gaiaLicensePublicKeyFingerprint(trustedPublicKeyPem);
const identity={verified:true,tenantMembershipVerified:true,userId:randomUUID(),
  tenantId:randomUUID()};
const deviceId="b".repeat(64),orderId=randomUUID(),invoiceId="in_TEST12345";
function license(){
  const now=Date.now(),stamp=new Date(now-1000).toISOString();
  return signGaiaWindowsLicense({
    format:GAIA_LICENSE_FORMAT,environment:"test",audience:"gaia-windows",
    licenseId:randomUUID(),orderId,invoiceId,
    tenantId:identity.tenantId,buyerId:identity.userId,deviceId,
    planCode:"starter",issuedAt:stamp,activeFrom:stamp,
    activeUntil:new Date(now+86400000).toISOString()
  },{privateKeyPem});
}
test("issuer does not read DB or issue challenges with flag disabled",async()=>{
  let count=0;
  const pool={query:async()=>{count++;},connect:async()=>{count++;}};
  const issuer=stripeWindowsSignedLicensing({pool,privateKeyPem});
  await assert.rejects(issuer.issueChallenge({identity,orderId,invoiceId,deviceId}),
    /ISSUER_DISABLED/);
  await assert.rejects(issuer.verifyAndIssue({
    identity,orderId,invoiceId,deviceId,proof:{}
  }),/ISSUER_DISABLED/);
  assert.equal(count,0);
});
test("TEST guard never grants Premium when disabled, even for a valid signed token",async()=>{
  let queries=0;
  const pool={query:async()=>{queries++;return {rowCount:1};}};
  const guard=gaiaStripeTestLicenseGuard({
    pool,trustedPublicKeyPem,expectedFingerprint
  });
  const result=await guard.inspect({identity,deviceId,licenseToken:license()});
  assert.equal(result.tier,"free");
  assert.equal(result.premium,false);
  assert.equal(queries,0);
});
test("signed token without matching server row fails closed",async()=>{
  let queries=0;
  const pool={query:async()=>{queries++;return {rowCount:0,rows:[]};}};
  const guard=gaiaStripeTestLicenseGuard({
    pool,trustedPublicKeyPem,expectedFingerprint,enabled:true
  });
  const result=await guard.inspect({identity,deviceId,licenseToken:license()});
  assert.equal(result.testEntitlementVerified,false);
  assert.equal(result.premium,false);
  assert.equal(queries,1);
});
test("authenticated matching TEST licence is still not commercial Premium",async()=>{
  const pool={query:async()=>({
    rowCount:1,rows:[{plan_code:"starter",
      active_until:new Date(Date.now()+600000).toISOString()}]
  })};
  const guard=gaiaStripeTestLicenseGuard({
    pool,trustedPublicKeyPem,expectedFingerprint,enabled:true
  });
  const result=await guard.inspect({identity,deviceId,licenseToken:license()});
  assert.equal(result.testEntitlementVerified,true);
  assert.equal(result.tier,"free");
  assert.equal(result.premium,false);
  assert.equal(result.signedTier,"starter");
});
test("a failed DB read does not grant entitlement",async()=>{
  const pool={query:async()=>{throw Error("db unavailable");}};
  const guard=gaiaStripeTestLicenseGuard({
    pool,trustedPublicKeyPem,expectedFingerprint,enabled:true
  });
  const result=await guard.inspect({identity,deviceId,licenseToken:license()});
  assert.equal(result.testEntitlementVerified,false);
  assert.equal(result.premium,false);
});
