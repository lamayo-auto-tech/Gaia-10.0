import { classifyProviderStage } from "./provider-diagnostics.mjs";
import { invalidSandboxSettings } from "./config-diagnostics.mjs";
import { allowedProbeBody } from "./body-guard.mjs";
/**
 * GAIA PicPay Chargeback / operator-only SANDBOX probe.
 * Fail closed until explicit secrets are configured in Supabase Edge Secrets.
 * OAuth POST + optional GET; never creates a payment or sends defenses.
 * Secret/token/chargeback payloads are never logged, saved, or returned.
 */
const OAUTH = "https://acquirer-platform.svc.ppay.me/oauth2/token";
const READ = "https://acquirer-platform.svc.ppay.me/v2/chargebacks";

function answer(code: number, status: string) {
  return new Response(JSON.stringify({
    environment: "sandbox", operation: "chargeback_read_only", status,
    chargesCreated: false, defensesSubmitted: false,
  }), {status: code, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  }});
}
async function equals(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [one,two] = await Promise.all([
    crypto.subtle.digest("SHA-256",encoder.encode(a)),
    crypto.subtle.digest("SHA-256",encoder.encode(b))
  ]);
  let diff=0; const x=new Uint8Array(one), y=new Uint8Array(two);
  for (let i=0;i<x.length;i++) diff |= x[i]^y[i];
  return diff===0;
}
async function safeJson(resp: Response, max: number): Promise<Record<string,unknown>> {
  // Bound streamed provider bodies even when Content-Length is missing.
  if (!resp.ok || Number(resp.headers.get("Content-Length") || "0") > max)
    throw Error("PROVIDER_REJECTED");
  if (!resp.body) throw Error("EMPTY_RESPONSE");
  const reader=resp.body.getReader();
  const chunks: Uint8Array[]=[];
  let size=0;
  try {
    while (true) {
      const part=await reader.read();
      if (part.done) break;
      size+=part.value.byteLength;
      if (size>max) {
        await reader.cancel();
        throw Error("LARGE_RESPONSE");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes=new Uint8Array(size);
  let offset=0;
  for (const chunk of chunks) {
    bytes.set(chunk,offset);
    offset+=chunk.byteLength;
  }
  const parsed: unknown=JSON.parse(new TextDecoder().decode(bytes));
  if (!parsed || typeof parsed!=="object" || Array.isArray(parsed)) throw Error("INVALID_RESPONSE");
  return parsed as Record<string,unknown>;
}

Deno.serve(async (req: Request) => {
  if (req.method!=="POST") return answer(405,"METHOD_NOT_ALLOWED");
  // No request body, custom host, transaction id, or card information is accepted.
  // Body is checked after operator authentication to avoid accepting data from anonymous callers.

  const enabled=Deno.env.get("GAIA_CHARGEBACK_SANDBOX_PROBE_ENABLED");
  const mode=Deno.env.get("GAIA_COMMERCE_MODE");
  const operator=Deno.env.get("GAIA_CHARGEBACK_SANDBOX_PROBE_KEY")||"";
  const clientId=Deno.env.get("GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_ID")||"";
  const clientSecret=Deno.env.get("GAIA_PICPAY_CHARGEBACK_SANDBOX_CLIENT_SECRET")||"";
  // Log fixed, non-secret setting names to the project's private Edge Logs.
  // Do not send diagnostic details to unauthenticated clients.
  const invalidSettings=invalidSandboxSettings({enabled,mode,operator,clientId,clientSecret});
  if (invalidSettings.length > 0) {
    console.warn("GAIA_PROBE_CONFIG_CHECK_FAIL:" + invalidSettings.join(","));
    return answer(503,"DISABLED_NOT_CONFIGURED");
  }

  const incoming=req.headers.get("x-gaia-probe-key")||"";
  // Operator-only diagnostics: never log header contents, digests, length,
  // partial key, Authorization token, or provider details.
  if (incoming.length===0) {
    console.warn("GAIA_PROBE_HEADER_CHECK:HEADER_MISSING");
    return answer(403,"ACCESS_DENIED");
  }
  if (incoming.length<43 || incoming.length>128) {
    console.warn("GAIA_PROBE_HEADER_CHECK:HEADER_LENGTH_INVALID");
    return answer(403,"ACCESS_DENIED");
  }
  if (!(await equals(incoming,operator))) {
    console.warn("GAIA_PROBE_HEADER_CHECK:HEADER_MISMATCH");
    return answer(403,"ACCESS_DENIED");
  }
  const action=req.headers.get("x-gaia-probe-action")||"auth";
  if (action!=="auth" && action!=="read") return answer(400,"ACTION_NOT_ALLOWED");
  if (!(await allowedProbeBody(req))) return answer(400,"BODY_NOT_ALLOWED");
  // Only operator-authenticated sandbox probes emit coarse outcome telemetry.
  // Never log request headers, buyer data, raw provider replies, or tokens.
  const audit = (result: "OAUTH_CONFIRMED" | "READ_ONLY_CONFIRMED" | "OAUTH_NOT_CONFIRMED" | "PROVIDER_NOT_CONFIRMED") => {
    console.info("GAIA_CHARGEBACK_SAFE_RESULT:" + result);
  };
  let providerStage = "oauth_fetch";
  let providerHttpStatus = 0;
  try {
    const authResponse=await fetch(OAUTH,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify({grant_type:"client_credentials",client_id:clientId,client_secret:clientSecret})
    });
    providerStage = "oauth_response";
    providerHttpStatus = authResponse.status;
    const auth=await safeJson(authResponse,16384);
    const token=auth.access_token;
    if (auth.token_type!=="Bearer" || typeof token!=="string" || token.length<20 || token.length>8192 ||
        !Number.isSafeInteger(auth.expires_in) || (auth.expires_in as number)<=0 || (auth.expires_in as number)>3600)
      {
        console.warn("GAIA_PICPAY_PROVIDER_STAGE:OAUTH_RESPONSE_INVALID");
        audit("OAUTH_NOT_CONFIRMED");
        return answer(502,"OAUTH_NOT_CONFIRMED");
      }
    if (action==="auth") { audit("OAUTH_CONFIRMED"); return answer(200,"OAUTH_CONFIRMED"); }
    providerStage = "list_fetch";
    providerHttpStatus = 0;
    const list=await fetch(READ,{
      method:"GET",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{Accept:"application/json",Authorization:"Bearer "+token}
    });
    providerStage = "list_response";
    providerHttpStatus = list.status;
    await safeJson(list,262144);
    audit("READ_ONLY_CONFIRMED");
    return answer(200,"READ_ONLY_CONFIRMED");
  } catch {
    console.warn("GAIA_PICPAY_PROVIDER_STAGE:" + classifyProviderStage(providerStage, providerHttpStatus));
    audit("PROVIDER_NOT_CONFIRMED");
    return answer(502,"PROVIDER_NOT_CONFIRMED");
  }
});