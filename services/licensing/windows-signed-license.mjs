import {
  createHash, createPrivateKey, createPublicKey, sign, verify
} from "node:crypto";

// GAIA Windows licence envelope v1. Pure cryptographic primitive.
// The trusted server must independently verify a settled Stripe invoice,
// authenticated tenant membership, P-256 hardware/device proof, anti-replay,
// entitlement uniqueness and revocation BEFORE calling issue.
// Never package the private key with Electron, the website or the repository.
export const GAIA_LICENSE_FORMAT = "gaia.windows.license.ed25519.v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEVICE=/^[a-f0-9]{64}$/;
const INVOICE=/^in_[A-Za-z0-9_]{5,}$/;
const PLANS=new Set(["starter","pro","studio"]);
const B64URL=/^[A-Za-z0-9_-]+$/;
const MAX_TERM_MS=32*24*60*60*1000;
const DEFAULT_SKEW_MS=300000;
const privatePem=(key)=>{
  if(typeof key!=="string"||!key.includes("BEGIN PRIVATE KEY"))
    throw Error("GAIA_LICENSE_SIGNING_KEY_UNAVAILABLE");
  const p=createPrivateKey(key);
  if(p.asymmetricKeyType!=="ed25519")
    throw Error("GAIA_LICENSE_SIGNING_KEY_ALGORITHM_INVALID");
  return p;
};
const publicKey=(key)=>{
  const k=createPublicKey(key);
  if(k.asymmetricKeyType!=="ed25519")
    throw Error("GAIA_LICENSE_PUBLIC_KEY_ALGORITHM_INVALID");
  return k;
};
export function gaiaLicensePublicKeyFingerprint(key){
  return createHash("sha256").update(
    publicKey(key).export({format:"der",type:"spki"})
  ).digest("hex");
}
const allowedClaims=[
  "format","environment","audience","licenseId","orderId","invoiceId",
  "tenantId","buyerId","deviceId","planCode","issuedAt","activeFrom","activeUntil"
];
function licenseClaims(input) {
  if(!input||typeof input!=="object"||Array.isArray(input)||
     Object.keys(input).some(k=>!allowedClaims.includes(k)))
    throw Error("GAIA_LICENSE_CLAIMS_INVALID");
  const result={};
  for(const k of allowedClaims) result[k]=input[k];
  if(result.format!==GAIA_LICENSE_FORMAT||
     result.environment!=="test"||result.audience!=="gaia-windows"||
     !UUID.test(result.licenseId??"")||
     !UUID.test(result.orderId??"")||
     !INVOICE.test(result.invoiceId??"")||
     !UUID.test(result.tenantId??"")||
     !UUID.test(result.buyerId??"")||
     !DEVICE.test(result.deviceId??"")||
     !PLANS.has(result.planCode))
    throw Error("GAIA_LICENSE_IDENTITY_INVALID");
  const [issued,from,until]=
    [result.issuedAt,result.activeFrom,result.activeUntil].map(x=>{
      if(typeof x!=="string"||!/^(?:19|20)\d{2}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x))
        throw Error("GAIA_LICENSE_TIME_INVALID");
      const ms=Date.parse(x);
      if(!Number.isSafeInteger(ms)||new Date(ms).toISOString()!==x)
        throw Error("GAIA_LICENSE_TIME_INVALID");
      return ms;
    });
  if(issued>from+DEFAULT_SKEW_MS||from>until||
     until-from>MAX_TERM_MS)
    throw Error("GAIA_LICENSE_PERIOD_INVALID");
  return result;
}
function decodeStrict(v){
  if(typeof v!=="string"||!B64URL.test(v)||v.length>4096)throw Error("GAIA_LICENSE_ENCODING_INVALID");
  const bytes=Buffer.from(v,"base64url");
  if(bytes.toString("base64url")!==v)throw Error("GAIA_LICENSE_ENCODING_INVALID");
  return bytes;
}
const reject=(reason)=>Object.freeze({valid:false,tier:"free",reason});

/** Trusted backend only: never call using untrusted client-supplied claims.
 * Receipt, membership and device proof must be checked in the same private
 * issuance transaction. This function does NOT itself authorize issuance. */
export function signGaiaWindowsLicense(claims,{privateKeyPem}={}){
  const canonical=licenseClaims(claims);
  const privateKey=privatePem(privateKeyPem);
  const payload=Buffer.from(JSON.stringify(canonical),"utf8");
  const input=Buffer.concat([
    Buffer.from(GAIA_LICENSE_FORMAT+"\n","utf8"),payload
  ]);
  const signature=sign(null,input,privateKey);
  if(signature.length!==64)throw Error("GAIA_LICENSE_SIGNATURE_INVALID");
  return payload.toString("base64url")+"."+signature.toString("base64url");
}

/** Desktop/client verifier with trusted pinned public key.
 * Offline checks cannot see refund/cancel/dispute events; the backend must
 * additionally check revocation and active subscription before premium API
 * operations. Pin/rotate public keys via a signed application update. */
export function verifyGaiaWindowsLicense(token,{
  trustedPublicKeyPem,expectedFingerprint,deviceId,tenantId,buyerId,
  expectedEnvironment="live",
  now=Date.now(),maxClockSkewMs=DEFAULT_SKEW_MS
}={}){
  try {
    if(typeof token!=="string"||token.length>8192)
      return reject("TOKEN_INVALID");
    if(!DEVICE.test(deviceId??"")||
       !UUID.test(tenantId??"")||!UUID.test(buyerId??"")||
       !Number.isSafeInteger(now)||
       !Number.isSafeInteger(maxClockSkewMs)||maxClockSkewMs<0||
       maxClockSkewMs>DEFAULT_SKEW_MS)
      return reject("VERIFICATION_CONTEXT_INVALID");
    const parts=token.split(".");
    if(parts.length!==2)return reject("TOKEN_PARTS_INVALID");
    const payload=decodeStrict(parts[0]),signature=decodeStrict(parts[1]);
    if(signature.length!==64)return reject("SIGNATURE_LENGTH_INVALID");
    const key=publicKey(trustedPublicKeyPem);
    const fingerprint=gaiaLicensePublicKeyFingerprint(key);
    if(expectedFingerprint!==fingerprint)
      return reject("UNTRUSTED_SIGNER");
    const input=Buffer.concat([Buffer.from(GAIA_LICENSE_FORMAT+"\n"),payload]);
    if(!verify(null,input,key,signature))return reject("SIGNATURE_INVALID");
    const raw=JSON.parse(payload.toString("utf8"));
    const claim=licenseClaims(raw);
    // Only the exact canonical JSON produced by the trusted issuer is valid.
    if(JSON.stringify(claim)!==payload.toString("utf8"))
      return reject("NONCANONICAL_PAYLOAD");
    // The stable GAIA desktop must reject TEST receipts by default.
    // Only an explicitly isolated test harness may validate test licenses.
    if(claim.environment!==expectedEnvironment)
      return reject("LICENSE_ENVIRONMENT_MISMATCH");
    if(claim.deviceId!==deviceId||claim.tenantId!==tenantId||
       claim.buyerId!==buyerId)
      return reject("DEVICE_OR_OWNER_MISMATCH");
    if(Date.parse(claim.issuedAt)>now+maxClockSkewMs)
      return reject("NOT_YET_ISSUED");
    if(now+maxClockSkewMs<Date.parse(claim.activeFrom))
      return reject("NOT_YET_ACTIVE");
    // No grace period on expiration: fail closed.
    if(now>=Date.parse(claim.activeUntil))
      return reject("EXPIRED");
    // A valid Ed25519 signature proves origin and integrity ONLY. It cannot
    // prove a charge wasn't refunded or a subscription wasn't canceled.
    // Never return an authoritative paid tier from the offline verifier.
    return Object.freeze({
      valid:true,tier:"free",signedTier:claim.planCode,premium:false,
      expiresAt:claim.activeUntil,
      licenseId:claim.licenseId,invoiceId:claim.invoiceId,
      requiresOnlineRevocationCheck:true
    });
  } catch {return reject("LICENSE_INVALID");}
}
