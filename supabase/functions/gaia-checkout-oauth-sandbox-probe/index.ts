/** GAIA PicPay Checkout OAuth diagnostics. Restricted to PicPay SANDBOX only. */
const oauthUrl="https://ecommerce-api.svcp.ppay.me/oauth2/token";
function reply(status:number,code:string) {
  return new Response(JSON.stringify({
    operation:"checkout_oauth_sandbox_auth_only",result:code,
    chargesCreated:false,subscriptionsCreated:false,licenseActivated:false
  }),{status,headers:{"Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
async function secureEqual(a:string,b:string) {
  if(a.length!==b.length || a.length<43 || a.length>128) return false;
  const encoder=new TextEncoder();
  const [x,y]=await Promise.all([
    crypto.subtle.digest("SHA-256",encoder.encode(a)),
    crypto.subtle.digest("SHA-256",encoder.encode(b))
  ]);
  const bx=new Uint8Array(x),by=new Uint8Array(y);
  let difference=0;
  for(let i=0;i<bx.length;i++) difference |= bx[i]^by[i];
  return difference===0;
}
Deno.serve(async(request:Request)=>{
  if(request.method!=="POST")return reply(405,"METHOD_NOT_ALLOWED");
  if(Deno.env.get("GAIA_COMMERCE_MODE")!=="sandbox")return reply(503,"SANDBOX_MODE_REQUIRED");
  if(Deno.env.get("GAIA_CHECKOUT_OAUTH_SANDBOX_PROBE_ENABLED")!=="true")
    return reply(503,"PROBE_DISABLED");
  const clientId=Deno.env.get("GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_ID")??"";
  const clientSecret=Deno.env.get("GAIA_PICPAY_CHECKOUT_SANDBOX_CLIENT_SECRET")??"";
  const operator=Deno.env.get("GAIA_CHECKOUT_OAUTH_OPERATOR_KEY")??"";
  if(clientId.length<8 || clientSecret.length<8 ||
     !/^[A-Za-z0-9_-]{43,128}$/.test(operator))
    return reply(503,"SECRETS_NOT_CONFIGURED");
  if(!(await secureEqual(request.headers.get("x-gaia-probe-key")??"",operator)))
    return reply(403,"ACCESS_DENIED");
  if(request.body) {
    try{
      const body=await request.text();
      if(body.length>16 || !["","{}"].includes(body.trim()))
        return reply(400,"BODY_NOT_ALLOWED");
    }catch{return reply(400,"BODY_NOT_ALLOWED");}
  }
  try{
    const response=await fetch(oauthUrl,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"Accept":"application/json","Content-Type":"application/json"},
      body:JSON.stringify({grant_type:"client_credentials",
        client_id:clientId,client_secret:clientSecret})
    });
    if(!response.ok || Number(response.headers.get("content-length")??"0")>16384)
      return reply(502,"AUTH_NOT_CONFIRMED");
    const raw=await response.text();
    if(raw.length>16384)return reply(502,"AUTH_NOT_CONFIRMED");
    const data=JSON.parse(raw);
    if(typeof data?.access_token!=="string" || data.access_token.length<20 ||
       !Number.isSafeInteger(data.expires_in) || data.expires_in<30)
      return reply(502,"AUTH_NOT_CONFIRMED");
    return reply(200,"AUTH_CONFIRMED");
  }catch{return reply(502,"AUTH_NOT_CONFIRMED");}
});
