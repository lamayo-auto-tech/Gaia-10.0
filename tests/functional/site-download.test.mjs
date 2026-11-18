// Portable verification subset: runs on Render's Linux static-site build
// when GitHub Actions runners are unavailable. All provider/network calls in
// these tests are mocked; no payments or outbound financial operations occur.
import "./wallet-storage.test.mjs";
import "./wallet-checkout.test.mjs";
import "./wallet-license.test.mjs";
import "./wallet-oauth-live-gate.test.mjs";
import "./wallet-provider-contract.test.mjs";
import "./wallet-live-receipt-compat.test.mjs";
import "./checkout-recurrence-sandbox.test.mjs";
import "./checkout-recurrence-workflow.test.mjs";
import "./checkout-recurrence-storage.test.mjs";
import "./checkout-webhook-reconciliation.test.mjs";
import "./picpay-payment-link-production.test.mjs";
import "./wallet-live-production.test.mjs";
import "../integration/wallet-live-gateway.test.mjs";
import "../integration/gaia-wallet-browser-cors.test.mjs";
import "./checkout-oauth-sandbox-probe.test.mjs";
import "./wallet-schema.test.mjs";
import "./device-proof.test.mjs";
import "./device-proof-http.test.mjs";
import "./device-transfer.test.mjs";
import "./commerce-mfa.test.mjs";
import "./device-transfer-http.test.mjs";
import "./commerce-account.test.mjs";
import "./commerce-auth-error-messages.test.mjs";
import "./gaia-campaign-center-and-commerce-ux.test.mjs";
import "./plans-and-tool-specifications.test.mjs";
import "./commerce-desktop-csp.test.mjs";
import "../desktop/candidate-isolation.test.mjs";
import "../desktop/tpm-device.test.mjs";
import "../desktop/commercial-signing-gate.test.mjs";
import "../desktop/windows-local-no-actions.test.mjs";
import "../desktop/installer-directory-recovery.test.mjs";
import "../desktop/startup-phase-diagnostics.test.mjs";
import "../desktop/picpay-local-oauth.test.mjs";
import "./gaia-update-and-password-recovery.test.mjs";
import "./local-signup-without-invite.test.mjs";
// Real staging HTTPS integration: no credentials, no money movements.
import "../integration/gaia-supabase-live.test.mjs";
import "../integration/picpay-link-production-health.test.mjs";
import "../integration/candidate-download-live.test.mjs";

import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const javascript=readFileSync(new URL("../../website/app.js",import.meta.url),"utf8");
const manifest=JSON.parse(readFileSync(new URL("../../website/release.json",import.meta.url),"utf8"));
const index=readFileSync(new URL("../../website/index.html",import.meta.url),"utf8");
const sha="a".repeat(64);

async function simulate(release) {
  const attributes={};
  const link={
    href:undefined,
    removeAttribute(name){delete attributes[name];if(name==="href")this.href=undefined;},
    setAttribute(name,value){attributes[name]=value;},
    textContent:""
  };
  const document={
    getElementById(id){return id==="gaia-direct-download"?link:null;},
    querySelectorAll(){return [];}
  };
  const fetch=async()=>({ok:true,json:async()=>release});
  runInNewContext(javascript,{document,fetch,URL});
  await new Promise(resolve=>setImmediate(resolve));
  return {enabled:attributes["aria-disabled"]==="false"&&typeof link.href==="string",link};
}

test("site never embeds a private repository download link",()=>{
  assert.match(index,/id="gaia-direct-download"/);
  assert.equal(manifest.publicDownloadAvailable,false);
  assert.equal(manifest.downloadUrl,null);
  assert.equal(Object.hasOwn(manifest,"restrictedDownloadUrl"),false);
});
test("GAIA site keeps download disabled without verified release URL",async()=>{
  const r=await simulate(manifest);
  assert.equal(r.enabled,false);
});
test("GAIA site rejects fake links, insecure scheme, missing hash and wrong filename",async()=>{
  const base={publicDownloadAvailable:true,sha256:sha,signed:true,windowsExecutionValidated:true,publisherApprovalPending:false,artifact:"gaia-1.4.0-windows-x64.exe"};
  for(const patch of [
    {downloadUrl:"https://github.com/owner/private/gaia-1.4.0-windows-x64.exe"},
    {downloadUrl:"http://cdn.example.com/gaia-1.4.0-windows-x64.exe"},
    {downloadUrl:"https://cdn.example.com/other-file.exe"},
    {downloadUrl:"https://cdn.example.com/gaia-1.4.0-windows-x64.exe?redirect=https://bad.test"},
    {sha256:"broken",downloadUrl:"https://cdn.example.com/gaia-1.4.0-windows-x64.exe"}
  ]) {
    const r=await simulate({...base,...patch});
    assert.equal(r.enabled,false,JSON.stringify(patch));
  }
});
test("GAIA site rejects unsigned, untested and unapproved Windows installers",async()=>{
  const base={publicDownloadAvailable:true,sha256:sha,artifact:"gaia-1.4.0-windows-x64.exe",
    signed:true,windowsExecutionValidated:true,publisherApprovalPending:false,
    downloadUrl:"https://cdn.example.com/gaia-1.4.0-windows-x64.exe"};
  for(const changed of [{signed:false},{windowsExecutionValidated:false},{publisherApprovalPending:true}]) {
    const r=await simulate({...base,...changed});
    assert.equal(r.enabled,false,JSON.stringify(changed));
  }
});
test("GAIA site unlocks actual EXE URL only on explicit public release manifest",async()=>{
  const r=await simulate({
    publicDownloadAvailable:true,sha256:sha,
    signed:true,windowsExecutionValidated:true,publisherApprovalPending:false,
    artifact:"gaia-1.4.0-windows-x64.exe",
    downloadUrl:"https://cdn.example.com/releases/gaia-1.4.0-windows-x64.exe"
  });
  assert.equal(r.enabled,true);
  assert.equal(r.link.href,"https://cdn.example.com/releases/gaia-1.4.0-windows-x64.exe");
});

// The user explicitly requested a direct evaluation EXE on Wix; do not
// misrepresent an unsigned Candidate as a signed, validated stable release.
test("Customer homepage uses genuine WhatsApp contacts and no engineering-status copy",()=>{
  const html=readFileSync(new URL("../../website/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../../website/assets/customer-site.css",import.meta.url),"utf8");
  assert.match(html,/class="customer-whatsapp-float"/);
  assert.match(html,/https:\/\/wa\.me\/5521975867586\?/);
  assert.match(html,/id="download"/);
  assert.match(html,/id="gaia-direct-download" hidden/);
  assert.match(css,/position:fixed/);
  assert.match(css,/prefers-reduced-motion/);
  assert.doesNotMatch(html,/em preparação|preview técnico|prévia técnica|candidato não homologado|Baixar Candidate|pagamentos ainda não habilitados|Proposta de R\$/i);
  assert.match(html,/href="https:\/\/gaia-1-5-candidate-installer\.onrender\.com\/gaia-1\.5\.0-candidate-[a-f0-9]{12}-windows-x64\.exe"/,
    "A verified, noncommercial 1.5.0 Candidate EXE must be linked");
  assert.match(html,/Baixar GAIA 1\.5\.0.*Avaliação/i);
  assert.match(html,/assinatura digital/i);
  assert.match(html,/pagamentos estão desabilitados/i);
  assert.doesNotMatch(html,/(?:executável assinado|homologado para vendas)/i);
  assert.doesNotMatch(html,/github\.com\/keday49c/);
});
test("Customer homepage exposes evaluation EXE but never claims signed stable download or payment is active",()=>{
  const html=readFileSync(new URL("../../website/index.html",import.meta.url),"utf8");
  assert.doesNotMatch(html,/href=["'](?:https:\/\/[^"']*)?\/payments\/checkout/);
  assert.doesNotMatch(html,/data-plan-select|id="gaia-direct-download"[^>]*href=/);
  assert.equal(manifest.publicDownloadAvailable,false);
  assert.equal(manifest.downloadUrl,null);
});

test("GAIA desktop login offers safe local password-recovery guidance",()=>{
  const app=readFileSync(new URL("../../client/src/App.tsx",import.meta.url),"utf8");
  const ext=readFileSync(new URL("../../shared/external-help.mjs",import.meta.url),"utf8");
  assert.match(app,/Esqueci minha senha/);
  assert.match(app,/Recuperar acesso ao GAIA/);
  assert.match(app,/Não desinstale o GAIA/);
  assert.match(app,/Solicitar ajuda pelo WhatsApp/);
  assert.match(app,/forgotLocalPassword/);
  assert.match(ext,/gaia_account_support: "https:\/\/wa\.me\/5521975867586"/);
  assert.doesNotMatch(app,/\/auth\/password-reset-without-proof/);
});

test("Brand logos and taglines use readable platform colors on the dark website",()=>{
  const fs=readFileSync;
  const html=fs(new URL("../../website/index.html",import.meta.url),"utf8");
  const css=fs(new URL("../../website/assets/customer-site.css",import.meta.url),"utf8");
  for(const brand of ["meta","googleads","tiktok","linkedin","spotify","amazon","pinterest","microsoft","snapchat"]) {
    assert.match(html,new RegExp('class="brand-'+brand+'"'));
    assert.match(css,new RegExp('\\.brand-'+brand+'\\{--brand-accent:#[A-Fa-f0-9]{6}\\}'));
  }
  assert.match(css,/article\[class\^="brand-"\] p\{color:var\(--brand-accent\)/);
  for(const [name,brandColor] of [["meta","#0866FF"],["spotify","#1ED760"],["pinterest","#E60023"],["googleads","#4285F4"],["tiktok","#25F4EE"],["snapchat","#FFFC00"],["amazon","#ffffff"]]) {
    const logo=fs(new URL("../../website/assets/brands/"+name+".svg",import.meta.url),"utf8");
    assert.ok(logo.includes(brandColor),"Missing readable "+name+" logo color");
  }
});
test("Professional and business CTA are real, accessible WhatsApp anchors",()=>{
  const html=readFileSync(new URL("../../website/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../../website/assets/customer-site.css",import.meta.url),"utf8");
  const anchors=[...html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)]
    .filter(match=>match[1].includes("customer-direct-whatsapp"));
  assert.equal(anchors.length,2);
  for(const anchor of anchors){
    assert.match(anchor[1],/href="https:\/\/wa\.me\/5521975867586\?text=/);
    assert.match(anchor[1],/target="_blank"/);
    assert.match(anchor[1],/rel="noopener noreferrer"/);
    assert.match(anchor[1],/aria-label=/);
  }
  assert.ok(anchors.some(x=>x[2].includes("Consultar opções")));
  assert.ok(anchors.some(x=>x[2].includes("Solicitar proposta")));
  assert.match(css,/\.customer-direct-whatsapp\{[^}]*pointer-events:auto/);
  assert.match(css,/\.customer-direct-whatsapp:focus-visible/);
});
