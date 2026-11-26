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
  assert.ok(installer.includes('StrCmp $1 "${GAIA_MARKER}" directory_allowed directory_rejected'));
  assert.ok(installer.includes('StrCmp $1 "${GAIA_MARKER}" candidate_dir_ready candidate_choose_new'));

});

test("silent install validates owner marker before copying application files",()=>{
  const section=installer.match(/^Section "GAIA"\r?\n([\s\S]*?)^SectionEnd\b/m)?.[1]??"";
  assert.ok(section.includes('StrCmp $1 "${GAIA_MARKER}" install_checked'));
  assert.ok(section.includes('IfFileExists "$INSTDIR\\*.*" 0 install_checked'));
  assert.match(section,/IfErrors 0 install_read_marker\s+Abort\s+install_read_marker:/);
  assert.match(section,/StrCmp \$1 "\$\{GAIA_MARKER\}" install_checked\s+Abort\s+install_unmarked:/);
  assert.match(section,/IfFileExists "\$INSTDIR\\\*\.\*" 0 install_checked\s+Abort\s+install_checked:/);
  const checked=section.indexOf('install_checked:'), copy=section.indexOf('File /r');
  assert.ok(checked>=0 && copy>checked);
});
test("uninstaller validates channel before deleting registry, shortcuts or directory",()=>{
  const section=installer.split('Section "Uninstall"')[1]?.split("SectionEnd")[0]??"";
  assert.ok(section.includes('StrCmp $1 "${GAIA_MARKER}" uninstall_owned'));
  for(const destructive of ['Delete "$DESKTOP','DeleteRegKey HKCU','RMDir /r "$INSTDIR"']) {
    assert.ok(section.indexOf(destructive)>section.indexOf('uninstall_owned:'),destructive);
  }
  assert.ok(section.indexOf('uninstall_owned:')>section.indexOf('StrCmp $1'));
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
