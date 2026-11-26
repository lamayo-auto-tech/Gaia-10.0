import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
const json=(p)=>JSON.parse(read(p));

test("1.8 source, generated NSIS metadata and workspace lockfile match",()=>{
  const p=json("package.json"),lock=json("package-lock.json");
  const nsis=read("desktop/installer.nsi");
  assert.equal(p.version,"1.8.0");
  assert.equal(lock.version,p.version);
  for(const name of ["","client","server"]){
    assert.equal(lock.packages[name].version,p.version,name);
  }
  for(const path of ["client/package.json","server/package.json"]){
    assert.equal(json(path).version,p.version,path);
  }
  const build=read("desktop/build.mjs");
  assert.ok(nsis.includes('VIProductVersion "${GAIA_APP_FILE_VERSION}"'));
  assert.ok(nsis.includes('VIAddVersionKey "ProductVersion" "${GAIA_APP_VERSION}"'));
  assert.ok(build.includes('DGAIA_APP_VERSION=${pkg.version}'));
  assert.ok(build.includes('DGAIA_APP_FILE_VERSION=${nsisFileVersion}'));
  assert.ok(build.includes('const nsisFileVersion = `${pkg.version}.0`;'));
  assert.doesNotMatch(nsis,/VIProductVersion "[0-9]/);
});

test("Windows signature check validates current version, never pinned 1.4",()=>{
  const trust=read("desktop/windows-trust.ps1");
  assert.match(trust,/Join-Path \$root 'package\.json'/);
  assert.match(trust,/\[regex\]::Escape\(\$version\)/);
  assert.match(trust,/GAIA_WINDOWS_INSTALLER_NAME/);
  assert.match(trust,/WINDOWS_PACKAGE_NAME_INVALID/);
  assert.match(trust,/Get-AuthenticodeSignature/);
  assert.doesNotMatch(trust,/gaia-1\.4\.0-windows-x64\.exe/);
});

test("local no-Actions smoke accepts the 1.5 download only by authentic manifest",()=>{
  const ps=read("scripts/windows/homologar-gaia-sem-actions.ps1");
  assert.match(ps,/fix\/gaia-provider-foundation-20261118/);
  assert.match(ps,/gaia\.public\.candidate\.v1/);
  assert.match(ps,/public\\.blob\\.vercel-storage/);
  assert.match(ps,/GAIA_CANDIDATE_SOURCE_COMMIT_OR_URL_MISMATCH/);
  assert.match(ps,/GAIA_INSTALLER_HASH_MISMATCH/);
  assert.match(ps,/GAIA_UNSIGNED_DEVELOPMENT_CANDIDATE_REQUIRES_EXPLICIT_OPT_IN/);
  assert.match(ps,/GAIA_STABLE_INSTALLATION_CHANGED/);
  assert.match(ps,/GAIA_EXISTING_CANDIDATE_CHANGED/);
  assert.match(ps,/GAIA_WALLET_CHECKOUT_ENABLED = "false"/);
});

test("published candidate provenance is distinct from the historical stable release",()=>{
  const candidate=json("website/candidate-release.json");
  const stable=json("website/release.json");
  assert.equal(candidate.channel,"candidate");
  assert.equal(candidate.version,"1.5.0");
  assert.match(candidate.sourceCommit,/^[a-f0-9]{40}$/);
  assert.equal(candidate.artifact.includes(candidate.sourceCommit.slice(0,12)),true);
  assert.match(candidate.sha256,/^[a-f0-9]{64}$/);
  assert.equal(candidate.sizeBytes,156887334);
  assert.equal(candidate.signed,false);
  assert.equal(candidate.windowsExecutionValidated,false);
  assert.equal(candidate.commercialBillingEnabled,false);
  assert.equal(candidate.licenseActivationEnabled,false);
  assert.equal(candidate.commercialReleaseApproved,false);
  assert.equal(candidate.paymentUseAllowed,false);
  assert.equal(candidate.downloadUrl, "https://xxd0pxdalras0ymh.public.blob.vercel-storage.com/gaia/windows/1.5.0/49abc33b7603ebbd/"+candidate.artifact+"?download=1");
  assert.equal(candidate.sha256,"49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c");
  assert.equal(stable.version,"1.4.0");
  assert.equal(stable.publicDownloadAvailable,false);
  assert.equal(stable.commercialReleaseApproved,false);
});

test("public site retains a permanent download entrypoint and never links to suspended Render",()=>{
  const html=read("website/index.html");
  const download=read("website/baixar.html");
  const channel=json("website/download-channel.json");
  assert.match(html,/href="baixar\.html"/);
  assert.doesNotMatch(html,/gaia-1-5-candidate-installer\.onrender\.com/);
  assert.match(download,/id="gaia-latest-exe" hidden/);
  assert.equal(channel.latestVersion,"1.5.0");
  assert.equal(channel.downloadAvailable,false);
  assert.equal(channel.downloadUrl,null);
  assert.equal(channel.publisherApproved,false);
});

test("customer diagnostic is byte-identical to the audited source and linked from status",()=>{
  const diagnostic=read("scripts/windows/diagnosticar-gaia-instalado.ps1");
  const hosted=read("website/diagnosticar-gaia-1.5.txt");
  const status=read("website/status.html");
  assert.equal(hosted,diagnostic);
  assert.match(status,/href="diagnosticar-gaia-1\.5\.txt"/);
  assert.match(diagnostic,/GAIA-Startup-Probe-/);
  assert.match(diagnostic,/originalProfileUntouched = \$true/);
  assert.match(diagnostic,/--user-data-dir=/);
  assert.doesNotMatch(diagnostic,/Remove-Item|ExecutionPolicy Bypass|GITHUB_TOKEN/);
  assert.match(status,/já pode ser baixado/i);
});

test("public legal and status pages are appropriate for customers",()=>{
  const legal=read("website/termos-contratacao.html");
  const status=read("website/status.html");
  assert.match(legal,/contratação de planos Premium está temporariamente indisponível/i);
  assert.match(legal,/exclusivamente cartão via Stripe Checkout/i);
  assert.match(legal,/Pix e outros meios permanecem desativados/i);
  assert.match(legal,/não realiza pagamentos fora|Não realize pagamentos fora/i);
  assert.doesNotMatch(legal,/gaia-wallet-2026\.11|Candidate disponível|P-256/i);
  assert.match(status,/central de downloads/i);
  assert.doesNotMatch(status,/Node\.js|GitHub Actions|homologação financeira|Candidate/i);
});
