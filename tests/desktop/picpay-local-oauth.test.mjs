import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const src=readFileSync(new URL("../../scripts/picpay/validar-oauth-checkout-sandbox.ps1",import.meta.url),"utf8");

test("local Checkout verifier uses official sandbox URL and only OAuth POST",()=>{
  assert.match(src,/https:\/\/ecommerce-api\.svcp\.ppay\.me\/oauth2\/token/);
  assert.match(src,/grant_type = 'client_credentials'/);
  assert.match(src,/Invoke-RestMethod -Uri \$uri -Method POST/);
  assert.doesNotMatch(src,/\/subscriptions|\/plans|\/payments|\/charges/);
});
test("local Checkout verifier masks input and never logs raw provider response",()=>{
  assert.match(src,/Read-Host .* -AsSecureString/);
  assert.match(src,/ZeroFreeBSTR/);
  assert.match(src,/PICPAY_CHECKOUT_SANDBOX_OAUTH_AUTENTICADO/);
  assert.doesNotMatch(src,/Write-Host.*\$(?:requestBody|response|secretText|clientId)/);
  assert.doesNotMatch(src,/Out-File|Set-Content|Add-Content|Export-Clixml|Start-Transcript/);
});
