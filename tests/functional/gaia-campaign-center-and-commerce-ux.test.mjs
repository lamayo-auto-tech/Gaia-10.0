import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HELP_URLS,externalHelpUrl} from "../../shared/external-help.mjs";

const read=path=>readFileSync(new URL("../../"+path,import.meta.url),"utf8");
const commerce=read("client/src/features/CommerceAccount.tsx");
const center=read("client/src/features/CampaignCenter.tsx");
const app=read("client/src/App.tsx");
const nav=read("client/src/features/NavIcon.tsx");
const confirmation=read("website/confirmacao-email.html");
const edge=read("supabase/functions/gaia-wallet-live-gateway/index.ts");

test("external commercial terms open only exact trusted HTTPS Wix URL",()=>{
  assert.match(HELP_URLS.gaia_commercial_terms,/^https:\/\/.+\/termos-contratacao\.html$/);
  assert.equal(externalHelpUrl(HELP_URLS.gaia_commercial_terms),HELP_URLS.gaia_commercial_terms);
  assert.equal(externalHelpUrl(HELP_URLS.gaia_commercial_terms+"?token=secret"),null);
  assert.match(commerce,/href=\{legalDocumentsUrl\}/);
});

test("signup requests the published confirmation page and never localhost",()=>{
  assert.match(commerce,/confirmacao-email\.html/);
  assert.match(commerce,/\/auth\/v1\/signup\?redirect_to=/);
  assert.match(commerce,/encodeURIComponent\(confirmationUrl\)/);
  assert.doesNotMatch(commerce,/confirmationUrl="http:\/\/localhost/);
  assert.match(confirmation,/history\.replaceState/);
  assert.match(confirmation,/no-referrer/);
  assert.match(confirmation,/location\.hash/);
  assert.doesNotMatch(confirmation,/localStorage|sessionStorage/);
});

test("wallet creation uncertainty never auto-retries or silently authorizes another purchase",()=>{
  assert.match(commerce,/walletNeedsReview/);
  assert.match(commerce,/ORDER_IN_PROGRESS/);
  assert.match(commerce,/PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT/);
  assert.match(commerce,/RECONCILE_BEFORE_RETRY/);
  assert.match(commerce,/disabled=\{!acceptedPolicies \|\| walletNeedsReview/);
  assert.match(commerce,/Atualizar status da assinatura/);
  assert.match(edge,/AND status IN \('created','creating','pending','uncertain','needs_review'\)/);
  assert.match(edge,/return \{http:503,code:"PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT"\}/);
});

test("central campaign workspace exposes existing controls without bypassing license validation",()=>{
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
