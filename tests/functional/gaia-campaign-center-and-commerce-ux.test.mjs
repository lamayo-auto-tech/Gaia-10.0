import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HELP_URLS,externalHelpUrl} from "../../shared/external-help.mjs";

const read=path=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const plans=read("client/src/features/PlanBenefits.tsx");
const checkout=read("client/src/features/StripeWindowsCheckout.tsx");
const session=read("client/src/features/stripeWindowsSession.ts");
const center=read("client/src/features/CampaignCenter.tsx");
const app=read("client/src/App.tsx");
const nav=read("client/src/features/NavIcon.tsx");
const confirmation=read("website/confirmacao-email.html");

test("commercial legal terms use pinned HTTPS URL, not arbitrary redirect",()=>{
  assert.match(HELP_URLS.gaia_commercial_terms,/^https:\/\/.+\/termos-contratacao\.html$/);
  assert.equal(externalHelpUrl(HELP_URLS.gaia_commercial_terms),HELP_URLS.gaia_commercial_terms);
  assert.equal(externalHelpUrl(HELP_URLS.gaia_commercial_terms+"?token=secret"),null);
  assert.match(checkout,/termsUrl/);
  assert.match(checkout,/accepted/);
});
test("Stripe-only desktop does not create payments during app startup",()=>{
  assert.doesNotMatch(app,/guestWalletInit|PicPayPixInfo|GuestWalletCheckout/);
  assert.doesNotMatch(plans,/PicPay|GuestWalletCheckout/);
  assert.match(checkout,/stripeWindowsEnroll/);
  assert.match(checkout,/idempotencyKey/);
  assert.match(session,/if\(!stripeWindowsTestConfigured/);
  assert.match(session,/\/v1\/stripe\/test-subscription\/enroll/);
});
test("Stripe checkout waits for server readiness and cannot grant Premium on redirect",()=>{
  assert.match(checkout,/control\.checkoutEnabled!==true/);
  assert.match(checkout,/GAIA_STRIPE_TEST_SERVER_NOT_READY/);
  assert.match(checkout,/GAIA_STRIPE_TEST_CHECKOUT_UNTRUSTED/);
  assert.doesNotMatch(checkout,/updateCommerceSession|activeCommerceTier/);
  assert.doesNotMatch(session,/\/v1\/wallet\//);
  assert.match(confirmation,/history\.replaceState/);
  assert.doesNotMatch(confirmation,/localStorage|sessionStorage/);
});
test("central campaign workspace keeps permissions and human approvals",()=>{
  assert.match(app,/campaign_center: "Central de campanhas"/);
  assert.match(app,/<CampaignCenter/);
  assert.match(nav,/campaign_center:/);
  assert.match(center,/role="tablist"/);
  assert.match(center,/commerceAllowed\(current\.minimum\)/);
  for(const name of ["Dashboard","Campaigns","NativeCampaigns","Operations","Connections"]){
    assert.match(center,new RegExp("<"+name+"\\b"));
  }
  assert.match(center,/api<"IntegrationList">/);
  assert.match(center,/x\.status==="connected"/);
  assert.doesNotMatch(center,/fetch\(\s*"https:\/\/.*ads/);
  assert.match(center,/não significa autorização para publicar/i);
});
