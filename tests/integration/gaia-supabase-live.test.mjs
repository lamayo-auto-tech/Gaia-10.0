import test from "node:test";
import assert from "node:assert/strict";

/**
 * Integration smoke checks against the deployed Supabase staging function.
 * These requests are read-only or deliberately disabled endpoints, never
 * authenticated customer actions. No secrets, personal data or orders.
 * Run from Render build (outbound HTTPS supported), not in production UI.
 */
const root="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-commerce-sandbox-gateway";
const allowedOrigin="https://gaia-site-staging.onrender.com";
const rejectedOrigin="https://untrusted-gaia.example";
async function probe(path,{method="GET",origin,body}={}) {
  const response=await fetch(root+path,{
    method,redirect:"error",cache:"no-store",
    // Cold starts and transient HTTPS latency may exceed 15 seconds. Do not
    // retry POST requests: negative payment probes must stay single-shot.
    signal:AbortSignal.timeout(30000),
    headers:{
      ...(origin?{Origin:origin}:{}),
      ...(body?{"Content-Type":"application/json"}:{})
    },
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const raw=await response.text();
  assert.ok(raw.length<8192,"Unexpectedly large public response");
  return {status:response.status,body:raw?JSON.parse(raw):{},headers:response.headers};
}
test("Supabase HTTPS health and actual private PostgreSQL readiness",async()=>{
  const health=await probe("/health");
  assert.equal(health.status,200);
  assert.equal(health.body.status,"staging");
  assert.equal(health.body.paymentsEnabled,false);
  assert.equal(health.body.licensesEnabled,false);
  assert.equal(health.body.deviceLimit,1);
  const ready=await probe("/ready");
  assert.equal(ready.status,200,"DB not connected or unavailable");
  assert.equal(ready.body.ready,true);
  assert.equal(ready.body.paymentsEnabled,false);
  assert.equal(ready.body.licensesEnabled,false);
});
test("PicPay checkout and paid license cannot be activated via public API",async()=>{
  for(const path of ["/v1/wallet/checkout","/v1/wallet/license"]) {
    const x=await probe(path,{method:"POST",body:{}});
    assert.equal(x.status,503,path);
    assert.equal(x.body.code,"COMMERCIAL_PAYMENTS_DISABLED");
  }
});
test("Commercial account enrollment and subscription require verified login",async()=>{
  const enroll=await probe("/v1/account/enroll",{method:"POST"});
  assert.equal(enroll.status,401);
  assert.equal(enroll.body.code,"CONFIRMED_LOGIN_REQUIRED");
  const account=await probe("/v1/wallet/my-subscription");
  assert.equal(account.status,401);
  assert.equal(account.body.code,"CONFIRMED_LOGIN_REQUIRED");
});
test("CORS strictly permits GAIA Render origin, rejects another website",async()=>{
  const okay=await probe("/health",{origin:allowedOrigin});
  assert.equal(okay.status,200);
  assert.equal(okay.headers.get("access-control-allow-origin"),allowedOrigin);
  const rejected=await probe("/health",{origin:rejectedOrigin});
  assert.equal(rejected.status,403);
  assert.equal(rejected.body.code,"ORIGIN_NOT_ALLOWED");
  assert.equal(rejected.headers.get("access-control-allow-origin"),null);
});
test("CORS preflight is enabled only for the approved origin",async()=>{
  const response=await fetch(root+"/v1/account/enroll",{
    method:"OPTIONS",redirect:"error",signal:AbortSignal.timeout(15000),
    headers:{Origin:allowedOrigin,"Access-Control-Request-Method":"POST",
      "Access-Control-Request-Headers":"authorization"}
  });
  assert.equal(response.status,204);
  assert.equal(response.headers.get("access-control-allow-origin"),allowedOrigin);
});

test("Supabase Auth does not expose its health endpoint without an API key",async()=>{
  const response=await fetch("https://mcyazcafcjefpqawepcy.supabase.co/auth/v1/health",{
    method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)
  });
  assert.equal(response.status,401,"Unexpected anonymous access to Auth endpoint");
});
test("Supabase Auth is reachable with its publishable project key",async(t)=>{
  // Public/publishable project key is not a merchant token or service_role.
  // Inject it as a Render build-only environment variable, never in JS served
  // by website/ or in logs. CI environments without it explicitly skip.
  const key=process.env.GAIA_SUPABASE_PUBLISHABLE_KEY;
  if(!key) {t.skip("Project publishable key not configured in this CI");return;}
  assert.ok(key.startsWith("sb_publishable_"));
  const response=await fetch("https://mcyazcafcjefpqawepcy.supabase.co/auth/v1/health",{
    method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{apikey:key}
  });
  assert.equal(response.status,200,"Supabase Auth health request with key unavailable");
  const text=await response.text();
  assert.ok(text.length<8192,"Unexpected auth health response size");
});
test("Wallet OAuth probe refuses unauthenticated operation without contacting the provider",async()=>{
  const base="https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-wallet-oauth-probe";
  const response=await fetch(base,{
    method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{"Content-Type":"application/json"},body:"{}"
  });
  // Explicitly disabled means 503, configured-but-unauthorized means 403.
  // Neither path may return a token or call the PicPay provider.
  assert.ok([403,503].includes(response.status),"Wallet OAuth was exposed anonymously");
  const text=await response.text();
  assert.ok(text.length<2048);
  const body=JSON.parse(text);
  assert.equal(body.chargesCreated,false);
  assert.equal(body.licenseActivated,false);
  assert.notEqual(body.result,"OAUTH_CONFIRMED");
  assert.equal(Object.hasOwn(body,"access_token"),false);
});

test("Supabase Auth configuration requires verified email before commerce",async(t)=>{
  const key=process.env.GAIA_SUPABASE_PUBLISHABLE_KEY;
  if(!key){t.skip("Project publishable key not configured in this CI");return;}
  const response=await fetch("https://mcyazcafcjefpqawepcy.supabase.co/auth/v1/settings",{
    method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
    headers:{apikey:key}
  });
  assert.equal(response.status,200,"Auth settings endpoint not accessible with publishable key");
  const raw=await response.text();
  assert.ok(raw.length<16384);
  const settings=JSON.parse(raw);
  assert.equal(settings.mailer_autoconfirm,false,"Unsafe: commercial signup email auto-confirm is enabled or unverifiable");
});

test("Checkout OAuth sandbox probe refuses anonymous use and never initiates subscriptions",async()=>{
  const response=await fetch(
    "https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-checkout-oauth-sandbox-probe",{
      method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000),
      headers:{"Content-Type":"application/json"},body:"{}"
    }
  );
  assert.ok([403,503].includes(response.status),"Unexpected public Checkout OAuth access");
  const text=await response.text();
  assert.ok(text.length<2048);
  const body=JSON.parse(text);
  assert.equal(body.chargesCreated,false);
  assert.equal(body.subscriptionsCreated,false);
  assert.equal(body.licenseActivated,false);
  assert.notEqual(body.result,"AUTH_CONFIRMED");
  assert.equal(Object.hasOwn(body,"access_token"),false);
});
