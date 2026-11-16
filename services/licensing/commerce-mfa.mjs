import {createPublicKey,verify} from "node:crypto";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const b64url=/^[A-Za-z0-9_-]+$/;
const allowedAlgs=new Set(["ES256","RS256","EdDSA"]);
function decode(segment,maxBytes) {
  if(typeof segment!=="string" || segment.length>maxBytes*2 ||
     !b64url.test(segment))throw new Error("TRANSFER_MFA_JWT_INVALID");
  const result=Buffer.from(segment,"base64url");
  if(result.length>maxBytes || result.toString("base64url")!==segment)
    throw new Error("TRANSFER_MFA_JWT_INVALID");
  return result;
}

/**
 * Verifies Supabase Auth JWT signatures via the project's public asymmetric
 * JWKS and ties the subject to GoTrue's independently verified membership.
 * HS256 legacy tokens deliberately fail closed: no client-controlled JSON
 * or unverified JWT payload is accepted as step-up evidence.
 */
export function createGaiaTransferMfaVerifier({
  supabaseUrl,verifyBuyer,fetchImpl=fetch,now=()=>Date.now()
}) {
  if(typeof verifyBuyer!=="function" || typeof fetchImpl!=="function")
    throw new Error("TRANSFER_MFA_VERIFIER_NOT_CONFIGURED");
  const url=new URL(supabaseUrl);
  if(url.protocol!=="https:" || url.username || url.password ||
     url.pathname!=="/" || url.search || url.hash)
    throw new Error("TRANSFER_MFA_AUTH_ORIGIN_INVALID");
  const issuer=url.origin+"/auth/v1";
  const jwksUrl=issuer+"/.well-known/jwks.json";
  return async function verifyOwnerWithMfa(token) {
    if(typeof token!=="string" || token.length<80 || token.length>8192)
      return null;
    try {
      const segments=token.split(".");
      if(segments.length!==3)return null;
      const header=JSON.parse(decode(segments[0],1024).toString("utf8"));
      const claims=JSON.parse(decode(segments[1],4096).toString("utf8"));
      const alg=header?.alg, kid=header?.kid;
      if(!allowedAlgs.has(alg) || typeof kid!=="string" ||
         kid.length<8 || kid.length>160 || header?.crit !== undefined)
        return null;
      const time=Math.floor(now()/1000);
      if(claims?.iss!==issuer || claims?.aud!=="authenticated" ||
         claims?.role!=="authenticated" || claims?.aal!=="aal2" ||
         claims?.is_anonymous===true || !uuid.test(claims?.sub??"") ||
         !uuid.test(claims?.session_id??"") ||
         !Number.isSafeInteger(claims?.exp) ||
         !Number.isSafeInteger(claims?.iat) ||
         claims.exp<=time || claims.iat>time+30 ||
         (claims.nbf!==undefined && (typeof claims.nbf!=="number" || claims.nbf>time+30)))
        return null;
      if(!Array.isArray(claims.amr) || claims.amr.length>16)return null;
      // Use the actual TOTP factor completion time, not the access token's
      // issuance/refresh time, to enforce a five-minute step-up freshness.
      const factor=claims.amr.find(x=>x?.method==="totp" &&
        Number.isSafeInteger(x.timestamp) &&
        x.timestamp<=time && x.timestamp>=time-300);
      if(!factor)return null;

      const response=await fetchImpl(jwksUrl,{
        method:"GET",redirect:"error",cache:"no-store",
        signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}
      });
      if(!response.ok || Number(response.headers?.get?.("content-length")??"0")>32768)
        return null;
      const raw=await response.text();
      if(raw.length>32768)return null;
      const jwks=JSON.parse(raw);
      if(!Array.isArray(jwks.keys) || jwks.keys.length>16)return null;
      const keyInfo=jwks.keys.find(x=>x.kid===kid && (x.use===undefined || x.use==="sig") &&
        (!x.alg || x.alg===alg));
      if(!keyInfo || typeof keyInfo!=="object")return null;
      const key=createPublicKey({key:keyInfo,format:"jwk"});
      if(alg==="ES256" &&
         (key.asymmetricKeyType!=="ec" ||
          key.asymmetricKeyDetails?.namedCurve!=="prime256v1"))
        return null;
      if(alg==="RS256" &&
         (key.asymmetricKeyType!=="rsa" ||
          (key.asymmetricKeyDetails?.modulusLength??0)<2048))
        return null;
      if(alg==="EdDSA" && key.asymmetricKeyType!=="ed25519")return null;
      const signature=decode(segments[2],1024);
      const data=Buffer.from(segments[0]+"."+segments[1],"ascii");
      const valid=alg==="ES256" ?
        signature.length===64 && verify("sha256",data,
          {key,dsaEncoding:"ieee-p1363"},signature) :
        alg==="RS256" ? verify("RSA-SHA256",data,key,signature) :
        signature.length===64 && verify(null,data,key,signature);
      if(!valid)return null;
      // A signed JWT proves AAL2 and TOTP time, not account ownership.
      // Always check the current GoTrue identity and private membership too.
      const buyer=await verifyBuyer(token);
      if(!buyer?.verified || !buyer?.tenantMembershipVerified ||
         buyer.role!=="owner" || buyer.userId!==claims.sub ||
         !uuid.test(buyer.tenantId??""))
        return null;
      return Object.freeze({
        ...buyer,role:"owner",mfaVerified:true,
        authMethod:"supabase_aal2_verified",
        mfaVerifiedAt:new Date(factor.timestamp*1000).toISOString()
      });
    } catch {return null;}
  };
}
