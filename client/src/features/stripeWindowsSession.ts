/**
 * GAIA 1.6 Stripe-only subscription client transport.
 * No payment provider secrets, card data, or Premium decisions are held here.
 * Checkout remains disabled until the authenticated backend passes readiness.
 */
type Session = {
  access_token?: unknown; refresh_token?: unknown; expires_in?: unknown;
  user?: {is_anonymous?:boolean};
};
declare global {
  interface Window {
    gaiaGuestWallet?: {
      read:()=>Promise<string|null>;
      write:(refreshToken:string)=>Promise<boolean>;
      clear:()=>Promise<boolean>;
      openCheckout?:(url:string)=>Promise<boolean>;
    };
  }
}
const authOrigin=(import.meta.env.VITE_GAIA_COMMERCE_AUTH_URL??"").trim();
const apiOrigin=(import.meta.env.VITE_GAIA_LICENSING_API_URL??"").trim();
const publicKey=(import.meta.env.VITE_GAIA_COMMERCE_PUBLIC_KEY??"").trim();
const originsReady=()=>{
  try {
    const auth=new URL(authOrigin),api=new URL(apiOrigin);
    return auth.protocol==="https:"&&api.protocol==="https:"&&
      !auth.username&&!auth.password&&!api.username&&!api.password&&
      publicKey.length>10;
  }catch{return false;}
};
export const stripeWindowsTestConfigured =
  import.meta.env.VITE_GAIA_COMMERCE_ENABLED==="true" &&
  originsReady() &&
  import.meta.env.VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED==="true" &&
  import.meta.env.VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED==="true";
let active:{token:string;expiresAt:number}|null=null;
let pending:Promise<string>|null=null;
const endpoint=(path:string)=>{
  if(!path.startsWith("/v1/stripe/"))throw Error("GAIA_STRIPE_API_PATH_NOT_ALLOWED");
  const base=new URL(apiOrigin);
  if(base.pathname.startsWith("/functions/v1/")){
    return new URL(path.slice(1),base.href.endsWith("/")?base.href:base.href+"/");
  }
  return new URL(path,base);
};
async function authPost(path:string,body:object){
  const response=await fetch(new URL(path,authOrigin),{
    method:"POST",cache:"no-store",redirect:"error",
    headers:{apikey:publicKey,"content-type":"application/json"},
    body:JSON.stringify(body)
  });
  if(!response.ok)throw Error("GAIA_STRIPE_AUTH_UNAVAILABLE");
  return await response.json() as Session;
}
function validate(data:Session){
  const access=data.access_token,refresh=data.refresh_token;
  if(typeof access!=="string"||access.length<40||
     typeof refresh!=="string"||
     !/^[A-Za-z0-9_.-]{24,4096}$/.test(refresh))
    throw Error("GAIA_STRIPE_AUTH_SESSION_INVALID");
  const validity=Number(data.expires_in);
  return {access,refresh,expires:Math.max(30,Number.isFinite(validity)?validity:60)};
}
async function session(create:boolean){
  if(!stripeWindowsTestConfigured||typeof window==="undefined"||
     !window.gaiaGuestWallet)throw Error("GAIA_STRIPE_CHECKOUT_DISABLED");
  if(active&&active.expiresAt>Date.now()+60_000)return active.token;
  if(pending)return pending;
  pending=(async()=>{
    const stored=await window.gaiaGuestWallet!.read();
    const data=stored
      ?await authPost("/auth/v1/token?grant_type=refresh_token",{refresh_token:stored})
      :create?await authPost("/auth/v1/signup",{}):null;
    if(!data)throw Error("GAIA_STRIPE_SIGN_IN_REQUIRED");
    if(!stored&&data.user?.is_anonymous!==true)
      throw Error("GAIA_STRIPE_ANONYMOUS_SIGNUP_REJECTED");
    const values=validate(data);
    await window.gaiaGuestWallet!.write(values.refresh);
    active={token:values.access,expiresAt:Date.now()+values.expires*1000};
    return values.access;
  })().finally(()=>{pending=null});
  return pending;
}
export async function stripeWindowsRequest(
  path:string,method:"GET"|"POST"="GET",data?:Record<string,unknown>,create=false
):Promise<Record<string,unknown>> {
  const token=await session(create);
  const response=await fetch(endpoint(path),{
    method,cache:"no-store",redirect:"error",
    headers:{authorization:"Bearer "+token,
      ...(method==="POST"?{"content-type":"application/json"}:{})},
    ...(method==="POST"?{body:JSON.stringify(data??{})}:{})
  });
  const parsed=await response.json().catch(()=>null) as Record<string,unknown>|null;
  if(!response.ok)
    throw Error(typeof parsed?.code==="string" &&
      /^GAIA_STRIPE_[A-Z0-9_]{3,80}$/.test(parsed.code)
      ?parsed.code:"GAIA_STRIPE_BACKEND_UNAVAILABLE");
  return parsed??{};
}
export async function stripeWindowsEnroll(){
  // Separate from the retired legacy wallet path. The server must create an
  // authenticated tenant membership before allowing TEST checkout.
  return stripeWindowsRequest("/v1/stripe/test-subscription/enroll","POST",{},true);
}
