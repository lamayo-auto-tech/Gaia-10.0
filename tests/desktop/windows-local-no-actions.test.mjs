import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const probe=readFileSync(new URL("../../scripts/windows/diagnosticar-gaia-instalado.ps1",import.meta.url),"utf8");
const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
const installer=readFileSync(new URL("../../desktop/installer.nsi",import.meta.url),"utf8");
const repair=readFileSync(new URL("../../scripts/windows/reparar-gaia-candidate-electron.ps1",import.meta.url),"utf8");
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
  assert.ok(ps.includes("fix/gaia-18-windows-installer-version-20261121"));
  assert.ok(ps.includes('$declaredVersion -ne "1.8.0"'));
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

test("installed GAIA cannot claim completion without component manifest, Postgres tools and app",()=>{
  const required = [
    "resources\\component-versions.json",
    "resources\\app\\desktop\\main.mjs",
    "resources\\postgres\\bin\\initdb.exe",
    "resources\\postgres\\bin\\pg_ctl.exe",
    "resources\\postgres\\bin\\postgres.exe",
    "resources\\postgres-tools\\bin\\pg_dump.exe",
  ];
  for (const requiredFile of required) {
    assert.ok(installer.includes('IfFileExists "$INSTDIR\\'+requiredFile+'" 0 electron_runtime_missing'),requiredFile);
    assert.ok(ps.includes(requiredFile),requiredFile);
  }
  assert.match(build,/DESKTOP_REQUIRED_PACKAGE_FILE_MISSING/);
  for(const requiredFile of [
    "resources/component-versions.json",
    "resources/app/desktop/main.mjs",
    "resources/postgres/bin/initdb.exe",
    "resources/postgres/bin/pg_ctl.exe",
    "resources/postgres/bin/postgres.exe",
    "resources/postgres-tools/bin/pg_dump.exe"
  ]) assert.ok(build.includes(requiredFile),requiredFile);
  assert.match(ps,/GAIA_INSTALLED_PACKAGE_INCOMPLETE_/);
  assert.match(ps,/gaia-install\.id/);
  assert.match(ps,/Desinstalar GAIA Candidate\.exe/);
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

test("Candidate Electron repair uses pinned official distribution and never replaces GAIA.exe",()=>{
  assert.match(repair,/electron-v45\.2\.3-win32-x64\.zip/);
  assert.match(repair,/489cd061908e697394b004298bf5ffd345c935d10e8ca197ba819f019ab2dec0/);
  assert.match(repair,/GAIA_COMPONENT_VERSION_MANIFEST_MISSING_NO_REPAIR/);
  assert.match(repair,/GAIA_ELECTRON_VERSION_MISMATCH_NO_REPAIR/);
  assert.match(repair,/GAIA_ELECTRON_OFFICIAL_ZIP_SHA256_MISMATCH_NO_REPAIR/);
  assert.match(repair,/if \(\$item\.Name -eq 'electron\.exe'\) \{ continue \}/);
  assert.match(repair,/if \(Test-Path -LiteralPath \$destination\) \{ continue \}/);
  assert.match(repair,/if \(-not \$Repair\)/);
  assert.doesNotMatch(repair,/Copy-Item[^\n]*GAIA\.exe|Remove-Item[^\n]*\$installed|Join-Path \$env:APPDATA/);
});
test("Windows local validation smoke uses independent profile variables",()=>{
  assert.match(ps,/GAIA-Windows-Smoke-/);
  assert.match(ps,/\$smokeProfile/);
  assert.doesNotMatch(ps,/\$profile\b/i);
});

test("installer build refuses invite-only registration regressions before packaging",()=>{
  const registrationGate=build.indexOf("tests/functional/local-signup-without-invite.test.mjs");
  const electronStage=build.indexOf('join(downloads, "electron-win32")');
  assert.ok(registrationGate>0 && electronStage>registrationGate);
  assert.match(build,/execFileSync\(process\.execPath/);
});

test("installer Windows derives every advertised version from package.json",()=>{
  const pkg=JSON.parse(readFileSync(new URL("../../package.json",import.meta.url),"utf8"));
  assert.match(pkg.version,/^\d+\.\d+\.\d+$/);
  assert.ok(build.includes("DGAIA_APP_VERSION=${pkg.version}"));
  assert.ok(build.includes("DGAIA_APP_FILE_VERSION=${nsisFileVersion}"));
  assert.ok(build.includes("const nsisFileVersion = `${pkg.version}.0`;"));
  assert.match(build,/DESKTOP_INSTALLER_VERSION_INVALID/);
  for(const directive of [
    'VIProductVersion "${GAIA_APP_FILE_VERSION}"',
    'VIAddVersionKey "FileVersion" "${GAIA_APP_VERSION}"',
    'VIAddVersionKey "ProductVersion" "${GAIA_APP_VERSION}"',
    '"DisplayVersion" "${GAIA_APP_VERSION}"'
  ]) assert.ok(installer.includes(directive),directive);
  assert.match(installer,/!ifndef GAIA_APP_VERSION/);
  assert.match(installer,/!ifndef GAIA_APP_FILE_VERSION/);
  assert.doesNotMatch(installer,/VIProductVersion "[0-9]/);
  assert.doesNotMatch(installer,/"DisplayVersion" "[0-9]/);
});


test("native smoke refuses existing Candidate registry and shortcut ownership before installing", () => {
  for (const entry of [
    "HKCU:\\Software\\GAIA-Candidate",
    "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GAIA-Candidate",
    "GAIA Candidate.lnk",
    "GAIA_EXISTING_CANDIDATE_REGISTRATION_REQUIRES_SEPARATE_WINDOWS_TEST_USER",
    "GAIA_CANDIDATE_REGISTRATION_OWNERSHIP_MISMATCH",
  ]) assert.ok(ps.includes(entry), entry);
  assert.match(ps, /Assert-GaiaCandidateRegistrationFree\r?\n\$proc = Start-Process/);
  assert.match(ps, /GAIA_CANDIDATE_INSTALL_FAILED[^\n]*\nAssert-GaiaCandidateRegistrationOwned/);
  assert.match(ps, /Assert-GaiaCandidateRegistrationOwned\r?\n\s+\$end = Start-Process/);
  assert.match(ps, /Assert-GaiaCandidateRegistrationFree\r?\n\s+\$uninstalled = \$true/);
  assert.ok(ps.includes("fix/gaia-18-windows-smoke-isolation-20261124"));
  assert.match(ps, /preexistingCandidateRegistrationAbsent = \$true/);
  assert.match(ps, /candidateRegistrationRemoved = \$uninstalled/);
  // The preflight itself must not delete or rewrite the operator's entries.
  const guard = ps.slice(ps.indexOf("function Assert-GaiaCandidateRegistrationFree"), ps.indexOf("function Assert-GaiaCandidateRegistrationOwned"));
  assert.match(guard, /Test-Path -LiteralPath/);
  assert.doesNotMatch(guard, /Remove-Item|Set-ItemProperty|New-Item|Delete/);
});
