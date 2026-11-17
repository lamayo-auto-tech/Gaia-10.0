import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const probe=readFileSync(new URL("../../scripts/windows/diagnosticar-gaia-instalado.ps1",import.meta.url),"utf8");
const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
const installer=readFileSync(new URL("../../desktop/installer.nsi",import.meta.url),"utf8");
const ps=readFileSync(new URL("../../scripts/windows/homologar-gaia-sem-actions.ps1",import.meta.url),"utf8");
test("Windows local runner does not depend on GitHub-hosted actions or require elevation",()=>{
  assert.match(ps,/GAIA_REQUIRES_NATIVE_WINDOWS/);
  assert.match(ps,/GAIA_WINDOWS_INSTALL_DIR/);
  assert.match(ps,/GAIA_WINDOWS_PROFILE/);
  assert.match(ps,/tests\/desktop\/windows\.smoke\.mjs/);
  assert.doesNotMatch(ps,/gh run|GITHUB_TOKEN|Start-Process.*-Verb RunAs|ExecutionPolicy Bypass/);
});
test("Windows local runner blocks accidental stable upgrade or overwriting a candidate",()=>{
  assert.match(ps,/GAIA_VALIDATION_DIRECTORY_ALREADY_EXISTS/);
  assert.match(ps,/GAIA_EXISTING_CANDIDATE_CHANGED/);
  assert.match(ps,/GAIA_INSTALLED_ELECTRON_RUNTIME_MISSING_/);
  assert.match(ps,/\/S \/D=\$candidatePath/);
  assert.match(ps,/GAIA_STABLE_INSTALLATION_CHANGED/);
  assert.match(ps,/Programs\\GAIA Candidate/);
  assert.match(ps,/GAIA_INSTALLER_HASH_MISMATCH/);
});
test("Windows local runner prevents silently promoting unsigned candidate",()=>{
  assert.match(ps,/GAIA_UNSIGNED_DEVELOPMENT_CANDIDATE_REQUIRES_EXPLICIT_OPT_IN/);
  assert.match(ps,/commercialReleaseApproved = \$false/);
  assert.match(ps,/licensedPaymentsValidated = \$false/);
  assert.match(ps,/sourceCommit = \$sourceCommit/);
});
test("Windows local runner keeps payments disabled and builds only a committed feature branch",()=>{
  assert.match(ps,/GAIA_WINDOWS_BUILD_CHANNEL = "candidate"/);
  assert.match(ps,/GAIA_WALLET_CHECKOUT_ENABLED = "false"/);
  assert.match(ps,/GAIA_WALLET_LICENSE_ENABLED = "false"/);
  assert.match(ps,/GAIA_REQUIRES_APPROVED_FEATURE_BRANCH/);
  assert.match(ps,/GAIA_BUILD_REQUIRES_CLEAN_COMMITTED_SOURCE/);
});

test("Actions-free Windows candidate builder permits the isolated db-connect repair branch",()=>{
  assert.match(ps,/fix\/desktop-db-connect-20261117/);
  assert.match(ps,/GAIA_REQUIRES_APPROVED_FEATURE_BRANCH/);
  assert.match(ps,/\^v24\\\./);
});
test("installed GAIA probe does not change user data, require source checkout or expose secrets",()=>{
  assert.match(probe,/GAIA-Startup-Probe-/);
  assert.match(probe,/Resolve-GaiaExecutable/);
  assert.match(probe,/\[string\] \$ExecutablePath/);
  assert.match(probe,/CreateShortcut/);
  assert.match(probe,/InstallLocation/);
  assert.match(probe,/GAIA_EXECUTABLE_NOT_FOUND_CHECK_SHORTCUT_TARGET_OR_USE_EXECUTABLEPATH/);
  assert.doesNotMatch(probe,/GAIA_STABLE_EXECUTABLE_NOT_FOUND/);
  assert.match(probe,/--user-data-dir=/);
  assert.match(probe,/originalProfileUntouched = \$true/);
  assert.match(probe,/diagnostico-inicializacao\.json/);
  assert.match(probe,/api\/v1\/health\/ready/);
  assert.doesNotMatch(probe,/Remove-Item|robocopy|PGPASSWORD|credentials\.dpapi|ExecutionPolicy Bypass|GITHUB_TOKEN/);
});

test("Electron ICU and runtime files must be present before a Windows installer is created",()=>{
  assert.match(build,/DESKTOP_ELECTRON_RUNTIME_INCOMPLETE/);
  for(const name of ["icudtl.dat","resources.pak","v8_context_snapshot.bin"])
    assert.ok(build.includes(name),name);
});
test("isolated installed-app probe reports binary path and Electron ICU state safely",()=>{
  assert.match(probe,/executablePath = \$exe/);
  assert.match(probe,/electronRuntime = \$electronRuntime/);
  assert.match(probe,/exitCode = \$null/);
  assert.match(probe,/\$result\.exitCode = \$process\.ExitCode/);
  assert.match(probe,/icudtl\.dat/);
  assert.doesNotMatch(probe,/Remove-Item|Get-Content.*credentials|Read-Host.*password/);
});

test("NSIS checks Electron runtime before claiming a Candidate install succeeded",()=>{
  const fileCopy=installer.indexOf('File /r "${APP_DIRECTORY}');
  const marker=installer.indexOf('FileOpen $0 "$INSTDIR\\gaia-install.id" w');
  const guard=installer.indexOf('electron_runtime_missing:');
  assert.ok(fileCopy>=0 && guard>fileCopy && marker>guard);
  for(const name of ["icudtl.dat","resources.pak","v8_context_snapshot.bin"])
    assert.ok(installer.includes('IfFileExists "$INSTDIR\\'+name+'" 0 electron_runtime_missing'),name);
});
test("Windows smoke checks Electron files in an isolated directory and preserves existing installs",()=>{
  assert.match(ps,/existingCandidatePreserved = \$true/);
  assert.match(ps,/electronRuntimeVerified = \$true/);
  assert.match(ps,/GAIA_EXISTING_CANDIDATE_CHANGED/);
  assert.match(ps,/GAIA_INSTALLED_ELECTRON_RUNTIME_MISSING_/);
  assert.match(ps,/GAIA Candidate - Homologacao/);
  assert.doesNotMatch(ps,/Remove-Item\s+-LiteralPath\s+\$existingCandidatePath/);
});
