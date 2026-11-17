import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const api=readFileSync(new URL("../../server/src/http/app.ts",import.meta.url),"utf8");
const desktopBuild=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
const commerce=readFileSync(new URL("../../client/src/features/CommerceAccount.tsx",import.meta.url),"utf8");

test("Windows GAIA CSP permits ONLY pinned HTTPS Supabase commercial origin and its own local API",()=>{
  assert.match(api,/const commerceConnectSource = web/);
  assert.match(api,/\? ""\s*:\s*" https:\/\/mcyazcafcjefpqawepcy\.supabase\.co"/);
  assert.match(api,/connect-src 'self'"/);
  assert.doesNotMatch(api,/connect-src[^;\n]*https?:\/\/\*/);
  assert.doesNotMatch(api,/connect-src[^;\n]*\*\.supabase\.co/);
  assert.match(api,/object-src 'none'; frame-ancestors 'none'; base-uri 'self'/);
  assert.match(desktopBuild,/VITE_GAIA_COMMERCE_AUTH_URL:"https:\/\/mcyazcafcjefpqawepcy\.supabase\.co"/);
  assert.match(desktopBuild,/VITE_GAIA_LICENSING_API_URL:"https:\/\/mcyazcafcjefpqawepcy\.supabase\.co\/functions\/v1\/gaia-wallet-live-gateway"/);
});
test("login distinguishes network failure from rejected credentials or payments",()=>{
  assert.match(commerce,/err instanceof TypeError/);
  assert.match(commerce,/Não foi possível conectar ao servidor de assinaturas/);
  assert.match(commerce,/Nenhuma cobrança foi iniciada nesta etapa/);
  assert.match(commerce,/\/auth\/v1\/token\?grant_type=password/);
});
