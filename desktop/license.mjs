import { verifyLicense } from "../services/licensing/crypto.mjs";
/** This can be used in the next Windows build with the server's public key. */
export function desktopLicenseState({token,publicKeyPem,deviceId,now=Math.floor(Date.now()/1000)}) {
  if(!token)return {plan:"free",status:"free",paid:false,expiresAt:null};
  const claims=verifyLicense(token,{publicKeyPem,deviceId,now});
  if(!claims)return {plan:"free",status:"license_expired_or_invalid",paid:false,expiresAt:null};
  return {plan:claims.plan,status:"confirmed_offline",paid:true,expiresAt:new Date(claims.expiresAt*1000).toISOString()};
}
