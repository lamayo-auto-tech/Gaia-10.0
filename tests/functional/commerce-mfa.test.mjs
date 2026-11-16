import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {createGaiaTransferMfaVerifier} from "../../services/licensing/commerce-mfa.mjs";

const now=Date.UTC(2026,10,16,22,30,0);
const unix=Math.floor(now/1000);
const userId="123e4567-e89b-42d3-a456-426614174001";
const tenantId="123e4567-e89b-42d3-a456-426614174000";
const sessionId="123e4567-e89b-42d3-a456-426614174004";
const issuer="https://gaia-test.supabase.co/auth/v1";
const pair=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
const pub={...pair.publicKey.export({format:"jwk"}),kid:"gaia-test-signing-key",alg:"ES256",use:"sig"};
const base={
  iss:issuer,aud:"authenticated",role:"authenticated",aal:"aal2",
  sub:userId,session_id:sessionId,is_anonymous:false,
  iat:unix-30,exp:unix+3600,
  amr:[{method:"password",timestamp:unix-900},{method:"totp",timestamp:unix-45}]
};
const b64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
function token(claims=base,{privateKey=pair.privateKey,alg="ES256",kid=pub.kid}={}) {
  const head=b64({alg,kid,typ:"JWT"}),body=b64(claims);
  const input=Buffer.from(head+"."+body);
  const signed=alg==="ES256"?
    sign("sha256",input,{key:privateKey,dsaEncoding:"ieee-p1363"}):
    Buffer.from("fake-not-signed");
  return head+"."+body+"."+signed.toString("base64url");
}
function setup({membership=true,owner=true,keys=[pub]}={}) {
  const calls=[];
  const verifyBuyer=async jwt=>{
    calls.push({kind:"member",jwt});
    return membership?{verified:true,tenantMembershipVerified:true,userId,tenantId,
      role:owner?"owner":"billing_admin"}:null;
  };
  const fetchImpl=async url=>{
    calls.push({kind:"jwks",url});
    assert.equal(url,issuer+"/.well-known/jwks.json");
    return {ok:true,headers:{get:()=>null},text:async()=>JSON.stringify({keys})};
  };
  return {
    verify:createGaiaTransferMfaVerifier({
      supabaseUrl:"https://gaia-test.supabase.co/",
      verifyBuyer,fetchImpl,now:()=>now
    }),
    calls
  };
}
test("valid signed Supabase JWT with recent TOTP and current owner membership permits step-up",async()=>{
  const t=token(),{verify,calls}=setup();
  const id=await verify(t);
  assert.equal(id?.mfaVerified,true);
  assert.equal(id?.role,"owner");
  assert.equal(id?.authMethod,"supabase_aal2_verified");
  assert.equal(id?.mfaVerifiedAt,new Date((unix-45)*1000).toISOString());
  assert.deepEqual(calls.map(c=>c.kind),["jwks","member"]);
});
test("unverified and stale MFA tokens do not reach membership lookup",async()=>{
  for(const claims of [
    {...base,aal:"aal1"},
    {...base,amr:[{method:"totp",timestamp:unix-301}]},
    {...base,amr:[{method:"password",timestamp:unix-2}]},
    {...base,exp:unix-1},
    {...base,aud:"service_role"},
    {...base,is_anonymous:true},
    {...base,sub:"evil"},
    {...base,session_id:"invalid"}
  ]) {
    const {verify,calls}=setup();
    assert.equal(await verify(token(claims)),null,JSON.stringify(claims));
    assert.equal(calls.length,0);
  }
});
test("forged claims, wrong JWT key or HS256 never establish device transfer MFA",async()=>{
  const valid=token();
  const parts=valid.split(".");
  const forged=parts[0]+"."+b64({...base,aal:"aal2",
    amr:[{method:"totp",timestamp:unix}]})+"."+parts[2];
  assert.equal(await setup().verify(forged),null);
  const wrongKey=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
  assert.equal(await setup().verify(token(base,{privateKey:wrongKey.privateKey})),null);
  assert.equal(await setup().verify(token(base,{alg:"HS256"})),null);
  assert.equal(await setup({keys:[]}).verify(valid),null);
});
test("a verified MFA JWT is not sufficient without private active owner membership",async()=>{
  assert.equal(await setup({membership:false}).verify(token()),null);
  assert.equal(await setup({owner:false}).verify(token()),null);
});
test("client cannot choose a JWKS host or bypass HTTPS verification",()=>{
  assert.throws(()=>createGaiaTransferMfaVerifier({
    supabaseUrl:"http://gaia-test.supabase.co/",verifyBuyer:async()=>null
  }),/AUTH_ORIGIN_INVALID/);
});
