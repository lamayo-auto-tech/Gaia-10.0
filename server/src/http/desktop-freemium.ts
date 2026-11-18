import type {Request} from "express";
import {ApplicationError} from "../domain/errors.js";

export type PremiumTier="starter"|"pro"|"studio";
const order:Record<PremiumTier,number>={starter:1,pro:2,studio:3};
const statusUrl="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/my-subscription";
// Guest purchases are attached to a real Supabase anonymous user, not to
// an unauthenticated API key. The provider authenticates the same bearer and
// validates its own private order ledger on this separate read-only route.
const guestStatusUrl="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-live-gateway/v1/wallet/guest-subscription";

/** Scope checks to non-Free local features; read-only emergency controls stay free. */
export function desktopPremiumRequirement(path:string,method:string):PremiumTier|null {
  // Request.path is relative to the mounted /workspaces/:workspaceId router.
  if(/^\/campaign-operations(?:\/|$)/.test(path))return "studio";
  if(/^\/(?:native-campaigns|ad-inventory)(?:\/|$)/.test(path))
    return "pro";
  if(/^\/plans\/[^/]+\/(?:publish|actions|action-review|metrics(?:\.csv)?|refresh)(?:\/|$)/.test(path))
    return "pro";
  if(/^\/jobs(?:\/|$)/.test(path)&&method!=="GET")return "pro";
  if(/^\/integrations\/[^/]+\/resources(?:\/|$)/.test(path))
    return "pro";
  if(/^\/(?:assistant|command|live-voice|contacts|notifications)(?:\/|$)/.test(path))
    return "starter";
  if(/^\/integrations\/[^/]+\/(?:transcribe|templates)(?:\/|$)/.test(path))
    return "starter";
  return null;
}

export async function verifyDesktopPremium(
  req:Request,minimum:PremiumTier,
  fetchImpl:typeof fetch=fetch
):Promise<void>{
  const bearer=req.get("X-Gaia-Commerce-Token")??"";
  // Never accept local profile flags, posted tiers, or a user's claims about
  // payment. This bearer is verified by Supabase Auth and a DB read per call.
  if(!/^[A-Za-z0-9._-]{40,8192}$/.test(bearer))
    throw new ApplicationError("BILLING_ACCESS_REQUIRED");
  let response:Response;
  const init:RequestInit={
    method:"GET",redirect:"error",cache:"no-store",
    signal:AbortSignal.timeout(8500),
    headers:{Authorization:"Bearer "+bearer,Accept:"application/json"}
  };
  try{
    response=await fetchImpl(statusUrl,init);
    // Standard membership verification rejects genuinely anonymous buyers
    // with 401. Only then consult the explicit guest endpoint. Both endpoints
    // authenticate the caller server-side and read the buyer-owned order.
    // Do not fall back on 403, 409 or 5xx (privilege/service failures).
    if(response.status===401)
      response=await fetchImpl(guestStatusUrl,init);
  }catch{
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  }
  if(!response.ok){
    if([401,403,404].includes(response.status))
      throw new ApplicationError("BILLING_ACCESS_REQUIRED");
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  }
  if(Number(response.headers.get("content-length")??"0")>8192)
    throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");
  let r:unknown;
  try{
    const raw=await response.text();
    if(raw.length>8192)throw Error("BAD_RECEIPT");
    r=JSON.parse(raw);
  }catch{throw new ApplicationError("BILLING_PROVIDER_UNAVAILABLE");}
  const value=r as {plan?:unknown;status?:unknown;expiresAt?:unknown};
  const plan=typeof value?.plan==="string"?value.plan:"";
  const expires=typeof value?.expiresAt==="string"?Date.parse(value.expiresAt):NaN;
  if(value?.status!=="active" || !Number.isFinite(expires)||
     expires<=Date.now() || !Object.hasOwn(order,plan) ||
     order[plan as PremiumTier]<order[minimum])
    throw new ApplicationError("BILLING_ACCESS_REQUIRED");
}
