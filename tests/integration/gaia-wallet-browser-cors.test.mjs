import test from "node:test";
import assert from "node:assert/strict";

// Browser preflight from GAIA's local loopback origin. All requests are
// OPTIONS only: no customer credentials, orders, payments or mutations.
const origin="http://127.0.0.1:43219";
const host="https://mcyazcafcjefpqawepcy.supabase.co";
async function preflight(url,headers){
  const response=await fetch(url,{
    method:"OPTIONS",redirect:"error",cache:"no-store",
    signal:AbortSignal.timeout(30000),
    headers:{
      Origin:origin,
      "Access-Control-Request-Method":"POST",
      "Access-Control-Request-Headers":headers
    }
  });
  assert.ok([200,204].includes(response.status),
    "The HTTPS server rejected the Desktop preflight");
  const allowedOrigin=response.headers.get("access-control-allow-origin");
  assert.ok([origin,"*"].includes(allowedOrigin),
    "The commercial server denied the local Desktop origin");
  const allowedHeaders=(response.headers.get("access-control-allow-headers")??"").toLowerCase();
  for(const name of headers.split(",")){
    assert.ok(allowedHeaders==="*"||allowedHeaders.split(",").map(x=>x.trim()).includes(name),
      "Missing preflight permission for "+name);
  }
}
test("Supabase Auth accepts desktop-origin password login preflight",async()=>{
  await preflight(host+"/auth/v1/token?grant_type=password","content-type,apikey");
});
test("Wallet licensing gateway accepts desktop-origin commercial enrollment preflight",async()=>{
  await preflight(host+"/functions/v1/gaia-wallet-live-gateway/v1/account/enroll",
    "authorization,content-type");
});
