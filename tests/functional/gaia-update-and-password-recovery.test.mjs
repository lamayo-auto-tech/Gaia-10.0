import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  compareGaiaVersions,evaluateGaiaRelease,checkGaiaRelease,GAIA_RELEASE_MANIFEST
} from "../../desktop/update-checker.mjs";
const example={
  schema:"gaia.public.release.v1",channel:"stable",version:"1.5.0",
  product:"GAIA Windows",publicDownloadAvailable:true,
  signed:true,signedPublisher:"GAIA Publisher",
  windowsExecutionValidated:true,publisherApprovalPending:false,
  sourceVerified:true,commercialReleaseApproved:true,
  downloadRequiresGitHubRepositoryAccess:false,
  artifact:"gaia-1.5.0-windows-x64.exe",sha256:"a".repeat(64),
  sizeBytes:150000000,
  downloadUrl:"https://d8enwr2wi9twq.cloudfront.net/downloads/gaia-1.5.0-windows-x64.exe",
  currentVersionNotes:"Melhorias na segurança e experiência"
};
test("GAIA updates compare numeric semantic versions, not lexical strings",()=>{
  assert.equal(compareGaiaVersions("1.10.0","1.9.9"),1);
  assert.equal(compareGaiaVersions("1.4.0","1.4.0"),0);
  assert.equal(compareGaiaVersions("1.4.0","1.5.0"),-1);
  assert.throws(()=>compareGaiaVersions("1.4-beta","1.5.0"),/VERSION_INVALID/);
});
test("Update checker announces only genuinely newer approved signed releases",()=>{
  const r=evaluateGaiaRelease(example,"1.4.0");
  assert.equal(r.status,"available");
  assert.equal(r.version,"1.5.0");
  assert.equal(evaluateGaiaRelease({...example,downloadUrl:"https://d8enwr2wi9twq.cloudfront.net/downloads/gaia-1.5.0-aaaaaaaaaaaaaaaa-windows-x64.exe"},"1.4.0").status,"available");
  assert.equal(r.releasePage,"https://d8enwr2wi9twq.cloudfront.net/");
  assert.equal(evaluateGaiaRelease(example,"1.5.0").status,"current");
  assert.equal(evaluateGaiaRelease(example,"1.6.0").status,"current");
});
test("GAIA never announces unsigned, untested or unpublished candidate packages",()=>{
  for(const values of [{signed:false},{windowsExecutionValidated:false},
    {publisherApprovalPending:true},{publicDownloadAvailable:false},
    {channel:"candidate"},{downloadRequiresGitHubRepositoryAccess:true},
    {downloadRequiresGitHubRepositoryAccess:undefined},{sourceVerified:false},
    {sourceVerified:undefined},{commercialReleaseApproved:false},
    {commercialReleaseApproved:undefined}]){
    assert.equal(evaluateGaiaRelease({...example,...values},"1.4.0").status,
      "no_approved_release");
  }
});
test("GAIA refuses suspicious approved-release metadata and private repository downloads",()=>{
  for(const values of [{sha256:"bad"},{signedPublisher:""},
    {artifact:"different.exe"},{downloadUrl:"http://updates.example.org/gaia-1.5.0-windows-x64.exe"},
    {downloadUrl:"https://github.com/gaia/gaia-1.5.0-windows-x64.exe"},
    {downloadUrl:"https://unapproved.cloudfront.net/downloads/gaia-1.5.0-windows-x64.exe"},
    {downloadUrl:"https://d8enwr2wi9twq.cloudfront.net/downloads/gaia-1.5.0-bbbbbbbbbbbbbbbb-windows-x64.exe"},
    {downloadUrl:"https://d8enwr2wi9twq.cloudfront.net/downloads/gaia-1.5.0-windows-x64.exe?token=secret"},
    {sizeBytes:0},{version:"1.5.0-preview"}]){
    assert.throws(()=>evaluateGaiaRelease({...example,...values},"1.4.0"),
      /MANIFEST_INVALID/);
  }
});
test("Update check calls pinned GAIA AWS manifest read-only and without redirects",async()=>{
  let requests=0;
  const fetchImpl=async(url,options)=>{
    requests++;
    assert.equal(url,GAIA_RELEASE_MANIFEST);
    assert.equal(options.method,"GET");
    assert.equal(options.redirect,"error");
    assert.equal(options.cache,"no-store");
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json(example);
  };
  const result=await checkGaiaRelease({currentVersion:"1.4.0",fetchImpl});
  assert.equal(result.status,"available");
  assert.equal(requests,1);
});
test("Update check rejects oversized and malformed manifest bodies",async()=>{
  for(const response of [
    ()=>new Response("x".repeat(8193)),
    ()=>new Response("{}",{headers:{"content-length":"8193"}}),
    ()=>new Response(Uint8Array.of(0xff)),
    ()=>new Response("not json")
  ]){
    await assert.rejects(checkGaiaRelease({
      currentVersion:"1.4.0",fetchImpl:async()=>response()
    }),/GAIA_UPDATE_CHECK_FAILED/);
  }
});
test("Real GAIA public stable manifest currently prevents premature update notifications",()=>{
  const current=JSON.parse(readFileSync(new URL("../../website/release.json",import.meta.url),"utf8"));
  assert.equal(evaluateGaiaRelease(current,"1.4.0").status,"no_approved_release");
});
test("Windows application stages updater and notifies, but never executes downloaded EXE",()=>{
  const main=readFileSync(new URL("../../desktop/main.mjs",import.meta.url),"utf8");
  const preload=readFileSync(new URL("../../desktop/preload.cjs",import.meta.url),"utf8");
  const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
  const ui=readFileSync(new URL("../../client/src/features/Updates.tsx",import.meta.url),"utf8");
  for(const marker of ["Notification.isSupported()","6*60*60*1000",
      "gaia:update:check","gaia:update:available","trustedAppearanceSender"]){
    assert.ok(main.includes(marker),marker);
  }
  assert.match(preload,/gaiaUpdates/);
  assert.match(build,/"update-checker.mjs"/);
  assert.match(ui,/Verificar atualizações/);
  assert.match(ui,/N[eã]o há|Nenhuma atualização homologada/);
  assert.doesNotMatch(main,/execFile\([^)]*\.exe|spawn\([^)]*\.exe/);
});
test("Recovery reset includes one-time proof, key hash, rate limit and session invalidation",()=>{
  const migration=readFileSync(new URL("../../db/migrations/0018_password_recovery.sql",import.meta.url),"utf8");
  const auth=readFileSync(new URL("../../server/src/modules/auth/application.ts",import.meta.url),"utf8");
  const routes=readFileSync(new URL("../../server/src/http/product.ts",import.meta.url),"utf8");
  const app=readFileSync(new URL("../../client/src/App.tsx",import.meta.url),"utf8");
  const settings=readFileSync(new URL("../../client/src/features/Settings.tsx",import.meta.url),"utf8");
  const contract=JSON.parse(readFileSync(new URL("../../shared/contracts/openapi.yaml",import.meta.url),"utf8"));
  assert.match(migration,/CREATE TABLE gaia_identity.password_recovery/);
  assert.match(migration,/code_hash text NOT NULL UNIQUE/);
  assert.match(migration,/GRANT SELECT,INSERT,UPDATE ON gaia_identity.password_recovery TO gaia_auth/);
  for(const marker of ["randomBytes(32).toString(\"base64url\")",
    'this.vault.hash("recovery-key", code)','this.vault.equal(record.code_hash, hash)',
    'this.verifySessionCsrf(refreshToken, session, proof)',
    'password_recovered','password_recovery SET consumed_at=now()',
    'UPDATE gaia_identity.sessions SET revoked_at=now()']){
    assert.ok(auth.includes(marker),marker);
  }
  assert.match(auth,/this.rate\("recovery-ip:"/);
  assert.match(routes,/verifyPreauth\(cookies\(req\)\.gaia_preauth/);
  assert.match(routes,/\/auth\/recovery\/reset/);
  assert.match(routes,/\/auth\/recovery\/key/);
  assert.match(app,/Redefinir minha senha/);
  assert.match(settings,/Gerar ou substituir chave de recuperação/);
  for(const name of ["PasswordRecoveryKeyRequest","PasswordRecoveryKeyResult",
                     "PasswordRecoveryResetRequest","PasswordRecoveryResetResult"])
    assert.ok(contract.components.schemas[name]);
});
