/** GAIA Wallet OAuth read-only diagnostic. No charge creation, callbacks or license issuance. */
const oauthUrl = "https://api.picpay.com/oauth2/token";
function result(status, code) {
  return new Response(JSON.stringify({operation:"wallet_oauth_auth_only",result:code,chargesCreated:false,licenseActivated:false}), {
    status, headers: {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
  });
}
async function equal(a: string, b: string) {
  if (a.length!==b.length || a.length<43 || a.length>128) return false;
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([crypto.subtle.digest("SHA-256",enc.encode(a)),crypto.subtle.digest("SHA-256",enc.encode(b))]);
  let difference=0;
  new Uint8Array(x).forEach((v,i)=>{difference |= v ^ new Uint8Array(y)[i]});
  return difference===0;
}
Deno.serve(async (request: Request) => {
  if(request.method!=="POST") return result(405,"METHOD_NOT_ALLOWED");
  if(Deno.env.get("GAIA_COMMERCE_MODE")!=="sandbox") return result(503,"TEST_MODE_REQUIRED");
  if(Deno.env.get("GAIA_WALLET_OAUTH_PROBE_ENABLED")!=="true") return result(503,"PROBE_DISABLED");
  // Wallet E-commerce has no isolated sandbox: the OAuth URL is a LIVE PicPay endpoint.
  // Internal GAIA sandbox mode alone never authorizes this outbound request.
  // This approval only permits a token diagnostic, not charges or license activation.
  if(Deno.env.get("GAIA_WALLET_OAUTH_PRODUCTION_ENDPOINT_APPROVED")!=="true")
    return result(503,"LIVE_OAUTH_APPROVAL_REQUIRED");
  const id=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_ID")??"";
  const secret=Deno.env.get("GAIA_PICPAY_WALLET_CLIENT_SECRET")??"";
  // Only Wallet's dedicated operator key authorizes this test. Chargeback
  // credentials and seller callback tokens are unrelated to OAuth validation.
  const operator=Deno.env.get("GAIA_WALLET_OAUTH_PROBE_KEY")??"";
  if(!id || !secret || !/^[A-Za-z0-9_-]{43,128}$/.test(operator)) return result(503,"SECRETS_NOT_CONFIGURED");
  if(!(await equal(request.headers.get("x-gaia-probe-key")??"",operator))) return result(403,"ACCESS_DENIED");
  if(request.body) {
    let input:string;
    try {
      const body=await request.text();
      if(body.length>16) return result(400,"BODY_NOT_ALLOWED");
      input=body.trim();
    } catch { return result(400,"BODY_NOT_ALLOWED"); }
    if(input!=="" && input!=="{}") return result(400,"BODY_NOT_ALLOWED");
  }
  try {
    const response=await fetch(oauthUrl,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json","Accept":"application/json"},
      body:JSON.stringify({grant_type:"client_credentials",client_id:id,client_secret:secret})
    });
    if(!response.ok) {
      console.warn("GAIA_WALLET_OAUTH_FAILED_HTTP_"+response.status);
      return result(502,"OAUTH_NOT_CONFIRMED");
    }
    if(Number(response.headers.get("content-length")??"0")>16384) return result(502,"OAUTH_NOT_CONFIRMED");
    const text=await response.text();
    if(text.length>16384) return result(502,"OAUTH_NOT_CONFIRMED");
    const json=JSON.parse(text);
    if(typeof json.access_token!=="string" || json.access_token.length<20 || typeof json.expires_in!=="number" || json.expires_in<=0)
      return result(502,"OAUTH_NOT_CONFIRMED");
    // Never return access tokens, seller tokens, credentials, provider payloads or customer data.
    return result(200,"OAUTH_CONFIRMED");
  } catch {
    return result(502,"OAUTH_NOT_CONFIRMED");
  }
});