import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const nsis=readFileSync(new URL("../../desktop/installer.nsi",import.meta.url),"utf8");
const init=nsis.split("Function .onInit")[1]?.split("FunctionEnd")[0]??"";
const choose=nsis.split("Function GaiaChooseSafeCandidateDirectory")[1]?.split("FunctionEnd")[0]??"";
const dirLeave=nsis.split("Function GaiaDirectoryPageLeave")[1]?.split("FunctionEnd")[0]??"";
const guard=nsis.split("Function GaiaValidateDestinationOnLeave")[1]?.split("FunctionEnd")[0]??"";
const section=nsis.match(/^Section "GAIA"\r?\n([\s\S]*?)^SectionEnd\b/m)?.[1]??"";

test("installer directory page allows clicking Install and reports why a destination is blocked",()=>{
  const showAt=nsis.indexOf("!define MUI_DIRECTORYPAGE_VERIFYONLEAVE");
  const pageAt=nsis.indexOf("!insertmacro MUI_PAGE_DIRECTORY");
  assert.ok(showAt>=0&&showAt<pageAt,"MUI requires verify-on-leave before the page macro");
  assert.match(nsis,/!define MUI_PAGE_CUSTOMFUNCTION_LEAVE GaiaDirectoryPageLeave/);
  assert.match(nsis,/Function GaiaDirectoryPageLeave[\s\S]*GetInstDirError \$0/);
  assert.match(nsis,/\$0 == 2[\s\S]*Nao ha espaco livre suficiente/);
  assert.match(nsis,/\$0 != 0[\s\S]*pasta nova e vazia/);
  assert.match(nsis,/Escolha uma pasta nova e vazia/);
  assert.match(dirLeave,/Call GaiaValidateDestinationOnLeave/);
  assert.doesNotMatch(nsis,/Function \.onVerifyInstDir\b/);
});

test("only candidate startup selects an empty alternate when prior destination is occupied without our marker",()=>{
  assert.match(init,/!ifdef GAIA_CANDIDATE[\s\S]*Call GaiaChooseSafeCandidateDirectory[\s\S]*!endif/);
  assert.match(choose,/IfFileExists "\$INSTDIR\\gaia-install\.id"/);
  assert.match(choose,/StrCmp \$1 "\$\{GAIA_MARKER\}" candidate_dir_ready candidate_choose_new/);
  assert.match(choose,/IfFileExists "\$INSTDIR\\\*\.\*" 0 candidate_dir_ready/);
  assert.match(choose,/StrCpy \$INSTDIR "\$LOCALAPPDATA\\Programs\\\$\{GAIA_INSTALL_NAME\} - Nova \$2"/);
  assert.match(choose,/IfFileExists "\$INSTDIR\\\*\.\*" candidate_next_folder candidate_new_selected/);
  assert.match(choose,/IntCmp \$2 20 candidate_none_available candidate_try_folder candidate_none_available/);
  assert.match(choose,/A pasta anterior ja contem arquivos/);
  assert.doesNotMatch(choose,/RMDir|Delete "\$INSTDIR|File \/r/);
});

test("candidate and stable locations remain isolated at both directory choice and install time",()=>{
  assert.match(nsis,/!define GAIA_MARKER "br\.gaia\.desktop\.candidate"/);
  assert.match(nsis,/!define GAIA_MARKER "br\.gaia\.desktop"/);
  assert.match(nsis,/InstallDirRegKey HKCU/);
  assert.match(nsis,/RequestExecutionLevel user/);
  assert.match(guard,/IfFileExists "\$INSTDIR\\gaia-install\.id"/);
  assert.match(guard,/StrCmp \$1 "\$\{GAIA_MARKER\}" directory_allowed directory_rejected/);
  assert.match(guard,/IfFileExists "\$INSTDIR\\\*\.\*" directory_rejected directory_allowed/);
  assert.match(guard,/MessageBox MB_ICONEXCLAMATION\|MB_OK[\s\S]*Abort/);
  assert.match(section,/StrCmp \$1 "\$\{GAIA_MARKER\}" install_checked[\s\S]*Abort/);
  const safeCheck=section.indexOf('IfFileExists "$INSTDIR\\gaia-install.id"');
  const firstCopy=section.indexOf('File /r ');
  assert.ok(safeCheck>=0 && firstCopy>safeCheck,"channel marker validation must precede any file copy");
});
