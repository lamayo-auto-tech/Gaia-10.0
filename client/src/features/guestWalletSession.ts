import {updateCommerceSession,clearCommerceSession} from "./commerceAccess";

export type GuestWalletOrder={referenceId:string;plan:string;status:string;expiresAt:string|null};
export type GuestWalletSnapshot={
  plan:string;status:string;expiresAt:string|null;
  paymentsEnabled:boolean;deviceLinked:boolean;deviceLimit:number;
  transactions:GuestWalletOrder[]
};
type Session={access_token?:unknown;refresh_token?:unknown;expires_in?:unknown;user?:{is_anonymous?:boolean}};
declare global {
  interface Window {
    gaiaGuestWallet?:{
      read:()=>Promise<string|null>;
      write:(token:string)=>Promise<boolean>;
      clear:()=>Promise<boolean>;
      openCheckout?:(url:string)=>Promise<boolean>;
    }
  }
}
const authOrigin=(import.meta.env.VITE_GAIA_COMMERCE_AUTH_URL??"").trim();
const apiOrigin=(import.meta.env.VITE_GAIA_LICENSING_API_URL??"").trim();
const key=(import.meta.env.VITE_GAIA_COMMERCE_PUBLIC_KEY??"").trim();
// Reading an EXISTING paid receipt is independent of permission to create
// NEW charges. Turning off checkout must never lock out paying customers.
export const guestWalletRecoveryConfigured=
  import.meta.env.VITE_GAIA_COMMERCE_ENABLED==="true" &&
  /^https:\/\//.test(authOrigin)&&/^https:\/\//.test(apiOrigin)&&key.length>10;
export const guestWalletConfigured=
  guestWalletRecoveryConfigured &&
  // Only reviewed builds may initiate a new guest checkout.
  import.meta.env.VITE_GAIA_GUEST_CHECKOUT_VERIFIED==="true" &&
  import.meta.env.VITE_GAIA_COMMERCE_CHECKOUT_ENABLED==="true";
// Isolated Stripe TEST integration. Never enables PicPay or LIVE Stripe sales.
// Backend must independently verify every flag, order and buyer.
export const stripeWindowsTestConfigured=
  guestWalletRecoveryConfigured &&
  import.meta.env.VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED==="true" &&
  import.meta.env.VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED==="true";
let active:{token:string;validUntil:number}|null=null;
let authInFlight:Promise<string|null>|null=null;
let lastPendingReconcileAt=0;
function endpoint(path:string){
  const base=new URL(apiOrigin);
  if(base.pathname.startsWith("/functions/v1/")){
    const href=base.href.endsWith("/")?base.href:base.href+"/";
    return new URL(path.replace(/^\/+/, ""),href);
  }
  return new URL(path,base);
}
async function authCall(path:string,body:object){
  const r=await fetch(new URL(path,authOrigin),{
    method:"POST",redirect:"error",cache:"no-store",
    headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify(body)
  });
  if(!r.ok)throw new Error("GAIA_GUEST_AUTH_UNAVAILABLE");
  return await r.json() as Session;
}
function checkTokens(data:Session){
  const token=data.access_token,refresh=data.refresh_token;
  if(typeof token!=="string"||token.length<40||
     typeof refresh!=="string"||!/^[A-Za-z0-9_.-]{24,4096}$/.test(refresh))
    throw new Error("GAIA_GUEST_INVALID_SESSION");
  return {token,refresh,expires:Math.max(30,Number(data.expires_in)||60)};
}
async function session(create:boolean):Promise<string|null>{
  if(!guestWalletRecoveryConfigured||typeof window==="undefined"||!window.gaiaGuestWallet)
    return null;
  if(create&&!guestWalletConfigured&&!stripeWindowsTestConfigured)
    throw new Error("GAIA_GUEST_NEW_CHECKOUT_DISABLED");
  if(active&&active.validUntil>Date.now()+60_000)return active.token;
  if(authInFlight)return authInFlight;
  const perform=async()=>{
    const store=window.gaiaGuestWallet!;
    const saved=await store.read();
    if(saved){
      let renewed:Session;
      try{renewed=await authCall("/auth/v1/token?grant_type=refresh_token",{
        refresh_token:saved
      });}
      catch{
        // Never destroy the only recoverable paid identity merely because a
        // remote service failed. Do not create another guest on refresh errors.
        throw new Error("GAIA_GUEST_SESSION_RECOVERY_REQUIRED");
      }
      const values=checkTokens(renewed);
      await store.write(values.refresh);
      active={token:values.token,validUntil:Date.now()+values.expires*1000};
      return values.token;
    }
    if(!create)return null;
    const data=await authCall("/auth/v1/signup",{});
    if(data.user?.is_anonymous!==true)
      throw new Error("GAIA_GUEST_ANONYMOUS_AUTH_REQUIRED");
    const values=checkTokens(data);
    // A durable identity is required BEFORE any checkout request.
    await store.write(values.refresh);
    active={token:values.token,validUntil:Date.now()+values.expires*1000};
    return values.token;
  };
  authInFlight=perform().finally(()=>{authInFlight=null;});
  return authInFlight;
}
export async function guestWalletRequest(
  path:string,method:"GET"|"POST"="GET",data?:object,create=false
){
  const token=await session(create);
  if(!token)throw new Error("GAIA_GUEST_NO_SESSION");
  const r=await fetch(endpoint(path),{
    method,redirect:"error",cache:"no-store",
    headers:{Authorization:"Bearer "+token,
      ...(method==="POST"?{"Content-Type":"application/json"}:{})},
    ...(method==="POST"?{body:JSON.stringify(data??{})}:{})
  });
  const json=await r.json().catch(()=>null) as Record<string,unknown>|null;
  if(!r.ok)throw new Error(typeof json?.code==="string"?json.code:"GAIA_GUEST_SERVICE_UNAVAILABLE");
  return json??{};
}
export async function guestWalletAvailable(){
  if(!guestWalletConfigured||!window.gaiaGuestWallet)return false;
  const r=await fetch(endpoint("/health"),{method:"GET",cache:"no-store"});
  if(!r.ok)return false;
  const p=await r.json() as {guestCheckoutEnabled?:boolean;chargesEnabled?:boolean};
  return p.guestCheckoutEnabled===true&&p.chargesEnabled===true;
}
export async function guestWalletInit(){
  // Do not create a buyer identity or a new charge automatically.
  if(!guestWalletRecoveryConfigured||!window.gaiaGuestWallet)return null;
  if(!await session(false))return null;
  const previous=await guestWalletSnapshot();
  // An existing pending checkout might have been paid while GAIA was closed
  // and its PicPay callback might have failed. Read that exact reference,
  // NEVER call guest-checkout. Throttle reads across App and billing screens.
  const pending=previous.transactions.find(x=>x.status==="pending");
  const now=Date.now();
  if(!pending||now-lastPendingReconcileAt<5*60_000)return previous;
  lastPendingReconcileAt=now;
  try{
    await guestWalletRequest("/v1/wallet/guest-reconcile","POST",{
      referenceId:pending.referenceId
    });
    return await guestWalletSnapshot();
  }catch{
    // If PicPay is unavailable, no premium is granted from local state.
    // The existing payment remains recoverable with the same reference.
    return previous;
  }
}
export async function guestWalletEnroll(){
  return guestWalletRequest("/v1/wallet/guest-enroll","POST",{},true);
}
export async function guestWalletSnapshot(){
  const data=await guestWalletRequest("/v1/wallet/guest-subscription") as unknown as GuestWalletSnapshot;
  updateCommerceSession(active?.token??"",data);
  return data;
}
export async function guestWalletResetLocalOnly(){
  // Only used if no payment was ever initiated. Never discard paid identity.
  await window.gaiaGuestWallet?.clear();
  active=null;
  clearCommerceSession();
}
export function safePicPayWalletUrl(raw:unknown):string|null {
  if(typeof raw!=="string")return null;
  try{
    const u=new URL(raw);
    return u.protocol==="https:"&&u.hostname==="app.picpay.com"&&
      u.pathname.startsWith("/checkout/")&&!u.port&&!u.username&&
      !u.password&&!u.hash?u.toString():null;
  }catch{return null;}
}
