import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
  verify,
  timingSafeEqual,
} from "node:crypto";
export const LICENSE_ISSUER="gaia-license-service";
export const LICENSE_AUDIENCE="gaia-windows";
export const PAID_PLANS=Object.freeze(["starter","pro","studio"]);
const MAX_OFFLINE_SECONDS=72*3600;
export function secretHash(value) {
  if(typeof value!=="string"||value.length<32||value.length>256) throw new Error("INVALID_SECRET");
  return createHash("sha256").update(value,"utf8").digest("hex");
}
export function equalSecretHash(received,expected) {
  if(typeof received!=="string"||typeof expected!=="string"||!/^[a-f0-9]{64}$/.test(expected)) return false;
  try {
    const computed=Buffer.from(secretHash(received),"hex");
    return timingSafeEqual(computed,Buffer.from(expected,"hex"));
  } catch { return false; }
}
export function issueLicense({orderId,plan,deviceId,paidUntil,keyPem,now=Math.floor(Date.now()/1000)}) {
  if(!/^[a-f\d-]{36}$/i.test(orderId)||!PAID_PLANS.includes(plan)||!/^[a-f0-9]{64}$/.test(deviceId))throw new Error("INVALID_LICENSE_FIELDS");
  if(!Number.isSafeInteger(paidUntil)||paidUntil<=now)throw new Error("LICENSE_NOT_PAID");
  const exp=Math.min(paidUntil,now+MAX_OFFLINE_SECONDS);
  const payload={iss:LICENSE_ISSUER,aud:LICENSE_AUDIENCE,sub:orderId,plan,device:deviceId,iat:now,nbf:now-30,exp};
  const header=Buffer.from(JSON.stringify({alg:"EdDSA",typ:"JWT"})).toString("base64url");
  const data=Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput=header+"."+data;
  const key=createPrivateKey(keyPem);
  if(key.asymmetricKeyType!=="ed25519")throw new Error("LICENSE_SIGNING_ALGORITHM_INVALID");
  return signingInput+"."+sign(null,Buffer.from(signingInput),key).toString("base64url");
}
export function verifyLicense(token,{publicKeyPem,deviceId,now=Math.floor(Date.now()/1000),skew=90}) {
  if(typeof token!=="string"||token.length>6000||token.split(".").length!==3||!/^[a-f0-9]{64}$/.test(deviceId))return null;
  try {
    const [head,body,sig]=token.split(".");
    const h=JSON.parse(Buffer.from(head,"base64url").toString("utf8"));
    if(h.alg!=="EdDSA"||h.typ!=="JWT"||Object.keys(h).length!==2)return null;
    const key=createPublicKey(publicKeyPem);
    if(key.asymmetricKeyType!=="ed25519"||!verify(null,Buffer.from(head+"."+body),key,Buffer.from(sig,"base64url")))return null;
    const p=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
    if(p.iss!==LICENSE_ISSUER||p.aud!==LICENSE_AUDIENCE||!PAID_PLANS.includes(p.plan)||p.device!==deviceId||!/^[a-f\d-]{36}$/i.test(p.sub))return null;
    if(![p.exp,p.nbf,p.iat].every(Number.isSafeInteger))return null;
    if(p.exp<=now-skew||p.nbf>now+skew||p.iat>now+skew||p.exp>p.iat+MAX_OFFLINE_SECONDS)return null;
    return {plan:p.plan,orderId:p.sub,expiresAt:p.exp,deviceId:p.device};
  } catch { return null; }
}
