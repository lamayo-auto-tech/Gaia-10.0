import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const installer=readFileSync(new URL("../../desktop/installer.nsi",import.meta.url),"utf8");
const build=readFileSync(new URL("../../desktop/build.mjs",import.meta.url),"utf8");
const main=readFileSync(new URL("../../desktop/main.mjs",import.meta.url),"utf8");

test("candidate cannot share stable install directory and uninstall identity",()=>{
  assert.match(installer,/!ifdef GAIA_CANDIDATE/);
  assert.match(installer,/!define GAIA_INSTALL_NAME "GAIA Candidate"/);
  assert.match(installer,/!define GAIA_REG_NAME "GAIA-Candidate"/);
  assert.match(installer,/InstallDir "\$LOCALAPPDATA\\Programs\\\$\{GAIA_INSTALL_NAME\}"/);
  assert.match(installer,/Uninstall\\\$\{GAIA_REG_NAME\}/);
  assert.match(installer,/\$DESKTOP\\\$\{GAIA_INSTALL_NAME\}\.lnk/);
  assert.ok(installer.includes('FileRead $0 $1'));
  assert.ok(installer.includes('StrCmp $1 "${GAIA_MARKER}" allowed'));

});

test("candidate build packages a marker and only candidate NSIS flag",()=>{
  assert.match(build,/GAIA_WINDOWS_BUILD_CHANNEL === "candidate"/);
  assert.match(build,/desktop\/candidate\.marker/);
  assert.match(build,/DGAIA_CANDIDATE/);
});

test("candidate Electron profile and single-instance ID are isolated",()=>{
  assert.match(main,/existsSync\(join\(directory,"candidate\.marker"\)\)/);
  assert.match(main,/app\.setPath\("userData", join\(app\.getPath\("appData"\),"GAIA Candidate"\)\)/);
  assert.match(main,/br\.gaia\.desktop\.candidate/);
});
