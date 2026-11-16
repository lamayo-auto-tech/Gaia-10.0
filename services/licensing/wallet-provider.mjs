/** Server-only PicPay Wallet V2 read client.
 * No charge creation, capture, refund, recurring billing or customer data.
 */
const ORIGIN="https://api.picpay.com";
async function jsonResponse(response,maxBytes=16384) {
  if (!response.ok || Number(response.headers.get("content-length")??"0")>maxBytes)
    throw new Error("WALLET_PROVIDER_UNAVAILABLE");
  const text=await response.text();
  if(text.length>maxBytes) throw new Error("WALLET_PROVIDER_UNAVAILABLE");
  let body;
  try {body=JSON.parse(text);} catch {throw new Error("WALLET_PROVIDER_UNAVAILABLE");}
  if(!body || typeof body!=="object" || Array.isArray(body))
    throw new Error("WALLET_PROVIDER_UNAVAILABLE");
  return body;
}
export function walletStatusClient({clientId,clientSecret,fetchImpl=fetch}) {
  if(typeof clientId!=="string" || clientId.length<8 || typeof clientSecret!=="string" || clientSecret.length<8)
    throw new Error("WALLET_CREDENTIALS_NOT_CONFIGURED");
  let cache=null;
  let ongoing=null;
  async function token() {
    if(cache && cache.until>Date.now()+15000) return cache.value;
    if(ongoing) return ongoing;
    ongoing=(async()=>{
      const response=await fetchImpl(ORIGIN+"/oauth2/token",{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json","Content-Type":"application/json"},
        body:JSON.stringify({grant_type:"client_credentials",client_id:clientId,client_secret:clientSecret})
      });
      const data=await jsonResponse(response);
      if(typeof data.access_token!=="string" || data.access_token.length<20 ||
         !Number.isFinite(data.expires_in) || data.expires_in<=0 ||
         data.expires_in>86400) throw new Error("WALLET_OAUTH_INVALID");
      cache={value:data.access_token,until:Date.now()+Math.floor(data.expires_in*1000)};
      return cache.value;
    })();
    try{return await ongoing;}finally{ongoing=null;}
  }
  return Object.freeze({
    getAccessToken:()=>token(),
    async getDetails(referenceId) {
      if(typeof referenceId!=="string" || !/^[A-Za-z0-9_-]{1,64}$/.test(referenceId))
        throw new Error("WALLET_REFERENCE_INVALID");
      const access=await token();
      const response=await fetchImpl(ORIGIN+"/ecommerce/v2/payments/"+encodeURIComponent(referenceId),{
        method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json",Authorization:"Bearer "+access}
      });
      const data=await jsonResponse(response);
      // Expose only fields needed for reconciliation. No PII or provider secrets.
      if(data.referenceId!==referenceId || typeof data.status!=="string")
        throw new Error("WALLET_DETAILS_INVALID");
      return {
        referenceId:data.referenceId,status:data.status,
        authorizationId:data.authorizationId,
        summary:data.summary
      };
    },
    async getStatus(referenceId) {
      if(typeof referenceId!=="string" || !/^[A-Za-z0-9_-]{1,64}$/.test(referenceId))
        throw new Error("WALLET_REFERENCE_INVALID");
      const access=await token();
      const response=await fetchImpl(ORIGIN+"/ecommerce/v2/payments/"+encodeURIComponent(referenceId)+"/status",{
        method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json",Authorization:"Bearer "+access}
      });
      const data=await jsonResponse(response);
      if(typeof data.status!=="string") throw new Error("WALLET_STATUS_INVALID");
      return {status:data.status};
    }
  });
}
