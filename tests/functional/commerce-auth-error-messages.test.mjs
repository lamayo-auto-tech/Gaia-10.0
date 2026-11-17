import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";

const source=readFileSync(new URL("../../client/src/features/commercialAuthErrors.ts",import.meta.url),"utf8");
const compiled=ts.transpileModule(source,{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText;
const exports={};
runInNewContext(compiled,{exports});
const message=exports.commercialAuthErrorMessage;
const component=readFileSync(new URL("../../client/src/features/CommerceAccount.tsx",import.meta.url),"utf8");

test("invalid commercial credentials guide local-only users to separate signup",()=>{
  const m=message(400,"invalid_credentials","login");
  assert.match(m,/conta comercial/);
  assert.match(m,/Criar conta/);
  assert.doesNotMatch(m,/supabase\.co|token|senha fornecida/i);
});
test("unconfirmed email leads user to email verification",()=>{
  assert.match(message(400,"email_not_confirmed","login"),/confirmação/);
});
test("SMTP-only restricted signup names the admin-side dependency",()=>{
  assert.match(message(422,"email_address_not_authorized","signup"),/SMTP/);
});
test("rate-limited, disabled and degraded auth have distinct safe notices",()=>{
  assert.match(message(429,"","login"),/Muitas tentativas/);
  assert.match(message(403,"email_provider_disabled","signup"),/desabilitado/);
  assert.match(message(503,"","signup"),/indisponível/);
});
test("unknown provider response does not expose arbitrary error text",()=>{
  const m=message(400,"provider_internal_token_password_secret","login");
  assert.doesNotMatch(m,/provider_internal_token_password_secret/);
});
test("login UI decodes only server status and allowlisted error code",()=>{
  assert.match(component,/errorBody=await res\.json\(\)\.catch\(/);
  assert.match(component,/commercialAuthErrorMessage\(res\.status,code,operation\)/);
  assert.match(component,/Primeiro acesso à assinatura\?/);
  assert.match(component,/mode==="signup"/);
});
