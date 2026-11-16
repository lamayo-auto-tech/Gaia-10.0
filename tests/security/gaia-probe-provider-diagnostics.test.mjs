import test from "node:test";
import assert from "node:assert/strict";
import { classifyProviderStage } from "../../supabase/functions/gaia-chargeback-sandbox-probe/provider-diagnostics.mjs";
test("OAuth network error is coarse",()=>assert.equal(classifyProviderStage("oauth_fetch",0),"OAUTH_NETWORK_ERROR"));
test("OAuth rejection retains HTTP code only",()=>assert.equal(classifyProviderStage("oauth_response",401),"OAUTH_HTTP_401"));
test("OAuth 200 malformed response is generic",()=>assert.equal(classifyProviderStage("oauth_response",200),"OAUTH_RESPONSE_INVALID"));
test("GET network error is coarse",()=>assert.equal(classifyProviderStage("list_fetch",0),"LIST_NETWORK_ERROR"));
test("GET permissions error retains HTTP code only",()=>assert.equal(classifyProviderStage("list_response",403),"LIST_HTTP_403"));
test("GET malformed JSON is generic",()=>assert.equal(classifyProviderStage("list_response",200),"LIST_RESPONSE_INVALID"));
test("unknown stage never interpolates user data",()=>{
 const sensitive="secret_123_key";
 assert.equal(classifyProviderStage(sensitive,401),"UNKNOWN_FAILURE");
 assert(!classifyProviderStage(sensitive,401).includes(sensitive));
});
test("unexpected HTTP values are not logged",()=>{
 assert.equal(classifyProviderStage("oauth_response",-1),"OAUTH_RESPONSE_INVALID");
 assert.equal(classifyProviderStage("oauth_response","401"),"OAUTH_RESPONSE_INVALID");
});
