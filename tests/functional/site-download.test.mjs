// Portable verification subset: runs on Render's Linux static-site build
// when GitHub Actions runners are unavailable. All provider/network calls in
// these tests are mocked; no payments or outbound financial operations occur.
import "./wallet-storage.test.mjs";
import "./wallet-checkout.test.mjs";
import "./wallet-license.test.mjs";
import "./wallet-oauth-live-gate.test.mjs";
import "./wallet-provider-contract.test.mjs";
import "./checkout-recurrence-sandbox.test.mjs";
import "./checkout-recurrence-workflow.test.mjs";
import "./checkout-recurrence-storage.test.mjs";
import "./checkout-oauth-sandbox-probe.test.mjs";
import "./wallet-schema.test.mjs";
import "./device-proof.test.mjs";
import "./device-proof-http.test.mjs";
import "./device-transfer.test.mjs";
import "./commerce-mfa.test.mjs";
import "./device-transfer-http.test.mjs";
import "./commerce-account.test.mjs";
import "../desktop/candidate-isolation.test.mjs";
import "../desktop/tpm-device.test.mjs";
import "../desktop/commercial-signing-gate.test.mjs";
import "../desktop/windows-local-no-actions.test.mjs";
import "../desktop/picpay-local-oauth.test.mjs";
// Real staging HTTPS integration: no credentials, no money movements.
import "../integration/gaia-supabase-live.test.mjs";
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

// Staging Candidate is downloadable but must never be advertised as an
// approved commercial release. The main stable CTA remains fail-closed.
test("GAIA candidate download is labeled noncommercial and preserves stable gate",()=>{
  const candidate=JSON.parse(readFileSync(new URL("../../website/candidate-release.json",import.meta.url),"utf8"));
  const html=readFileSync(new URL("../../website/index.html",import.meta.url),"utf8");
  const stable=JSON.parse(readFileSync(new URL("../../website/release.json",import.meta.url),"utf8"));
  assert.equal(candidate.channel,"candidate");
  assert.equal(candidate.commercialReleaseApproved,false);
  assert.equal(candidate.commercialBillingEnabled,false);
  assert.equal(candidate.licenseActivationEnabled,false);
  assert.equal(candidate.signed,false);
  assert.equal(candidate.windowsExecutionValidated,false);
  assert.match(candidate.downloadUrl,/^https:\/\/gaia-candidate-installer-preview\.onrender\.com\/gaia-[0-9.]+-candidate-[a-f0-9]{12}-windows-x64\.exe$/);
  assert.match(candidate.sha256,/^[a-f0-9]{64}$/);
  assert.equal(stable.publicDownloadAvailable,false);
  assert.equal(stable.downloadUrl,null);
  assert.ok(html.includes(candidate.downloadUrl));
  assert.match(html,/Candidate para testes/);
  assert.match(html,/não permite cobranças ou licenças pagas/);
});
