Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!ifdef GAIA_CANDIDATE
  !define GAIA_INSTALL_NAME "GAIA Candidate"
  !define GAIA_REG_NAME "GAIA-Candidate"
  !define GAIA_MARKER "br.gaia.desktop.candidate"
!else
  !define GAIA_INSTALL_NAME "GAIA"
  !define GAIA_REG_NAME "GAIA"
  !define GAIA_MARKER "br.gaia.desktop"
!endif
!ifndef GAIA_APP_VERSION
  !error "GAIA_APP_VERSION must be provided by the build"
!endif
!ifndef GAIA_APP_FILE_VERSION
  !error "GAIA_APP_FILE_VERSION must be provided by the build"
!endif
Name "${GAIA_INSTALL_NAME}"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\Programs\${GAIA_INSTALL_NAME}"
InstallDirRegKey HKCU "Software\${GAIA_REG_NAME}" "InstallDir"
RequestExecutionLevel user
SetCompressor lzma
SetCompressorDictSize 32
VIProductVersion "${GAIA_APP_FILE_VERSION}"
VIAddVersionKey "ProductName" "${GAIA_INSTALL_NAME}"
VIAddVersionKey "FileDescription" "Instalador GAIA para Windows"
VIAddVersionKey "FileVersion" "${GAIA_APP_VERSION}"
VIAddVersionKey "ProductVersion" "${GAIA_APP_VERSION}"
VIAddVersionKey "LegalCopyright" "Criado por David Cruner. Licencas de terceiros preservadas."
VIAddVersionKey "CompanyName" "David Cruner"
ManifestDPIAware true
ShowInstDetails hide
BrandingText "GAIA - David Cruner"
!define MUI_ICON "${BRAND_DIRECTORY}${SOURCE_SEPARATOR}gaia.ico"
!define MUI_UNICON "${BRAND_DIRECTORY}${SOURCE_SEPARATOR}gaia.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${BRAND_DIRECTORY}${SOURCE_SEPARATOR}header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${BRAND_DIRECTORY}${SOURCE_SEPARATOR}welcome.bmp"
!define MUI_WELCOMEPAGE_TITLE "Bem-vindo ao ${GAIA_INSTALL_NAME}"
!define MUI_WELCOMEPAGE_TEXT "Seu centro de campanhas, ideias e resultados.$\r$\n$\r$\nCriado por David Cruner.$\r$\n$\r$\nO instalador inclui os componentes necessarios. Feche o GAIA antes de atualizar. Seus dados serao preservados."
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\GAIA.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir ${GAIA_INSTALL_NAME}"
!insertmacro MUI_PAGE_WELCOME
; Validate on click instead of silently disabling "Instalar". Explain a
; protected/occupied path and keep the user on this page if they picked one.
!define MUI_DIRECTORYPAGE_VERIFYONLEAVE
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE GaiaDirectoryPageLeave
!define MUI_DIRECTORYPAGE_TEXT_TOP "Escolha uma pasta vazia ou uma instalacao GAIA Candidate reconhecida. Para proteger seus dados, arquivos de outro programa nao serao substituidos."
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "Este instalador requer Windows 10 ou 11 de 64 bits."
    Abort
  ${EndIf}
  ${IfNot} ${AtLeastWin10}
    MessageBox MB_OK "O GAIA requer Windows 10 ou 11."
    Abort
  ${EndIf}
  FindWindow $0 "" "${GAIA_INSTALL_NAME}"
  ${If} $0 != 0
    MessageBox MB_OK "Feche o GAIA antes de instalar ou atualizar. Seus dados serao preservados."
    Abort
  ${EndIf}
  !ifdef GAIA_CANDIDATE
    ; A stale registry location or incomplete/legacy Candidate folder must
    ; not leave the default Directory page locked with a disabled button.
    Call GaiaChooseSafeCandidateDirectory
  !endif
FunctionEnd

Function GaiaDirectoryPageLeave
  GetInstDirError $0
  ${If} $0 == 2
    MessageBox MB_ICONEXCLAMATION|MB_OK "Nao ha espaco livre suficiente na unidade escolhida. Clique em Procurar e escolha outro disco ou libere espaco."
    Abort
  ${ElseIf} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "A pasta selecionada nao pode receber o GAIA. Ela pode conter arquivos sem o identificador da mesma instalacao ou pertencer a outro programa. Escolha uma pasta nova e vazia. Nenhum dado existente sera apagado."
    Abort
  ${EndIf}
  ; Validate ownership when the user clicks Instalar, not on every edit
  ; of the directory path. .onVerifyInstDir disables the Install button
  ; and can prevent the folder chooser from accepting a newly selected folder.
  Call GaiaValidateDestinationOnLeave
FunctionEnd

!ifdef GAIA_CANDIDATE
Function GaiaChooseSafeCandidateDirectory
  ; Keep upgrades in-place only when this is demonstrably OUR candidate.
  IfFileExists "$INSTDIR\gaia-install.id" 0 candidate_check_occupied
  FileOpen $0 "$INSTDIR\gaia-install.id" r
  IfErrors 0 candidate_read_marker
    Goto candidate_choose_new
  candidate_read_marker:
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${GAIA_MARKER}" candidate_dir_ready candidate_choose_new

  candidate_check_occupied:
  IfFileExists "$INSTDIR\*.*" 0 candidate_dir_ready

  candidate_choose_new:
  ; Preserve the existing folder intact, including installations that never
  ; received a channel marker. Choose a per-user empty fallback instead.
  StrCpy $2 1
  candidate_try_folder:
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${GAIA_INSTALL_NAME} - Nova $2"
  IfFileExists "$INSTDIR\*.*" candidate_next_folder candidate_new_selected
  candidate_next_folder:
  IntOp $2 $2 + 1
  IntCmp $2 20 candidate_none_available candidate_try_folder candidate_none_available

  candidate_new_selected:
  MessageBox MB_ICONINFORMATION|MB_OK "A pasta anterior ja contem arquivos que este instalador nao pode substituir com seguranca. Para preservar os dados, o GAIA selecionou automaticamente uma pasta nova e vazia: $INSTDIR. Você tambem pode escolher outra pasta vazia em Procurar."
  Goto candidate_dir_ready

  candidate_none_available:
  MessageBox MB_ICONSTOP|MB_OK "Nao encontramos uma pasta alternativa livre para instalar com seguranca. Selecione manualmente uma pasta vazia e execute o instalador novamente."
  Abort

  candidate_dir_ready:
FunctionEnd
!endif

Function GaiaValidateDestinationOnLeave
  ; Do not use .onVerifyInstDir: it disables the next button while the
  ; user types and can lock the built-in Browse dialog for empty paths.
  ; The same channel ownership check is repeated in Section "GAIA", so
  ; silent /S /D= installations cannot bypass it.
  IfFileExists "$INSTDIR\gaia-install.id" 0 directory_unmarked
  FileOpen $0 "$INSTDIR\gaia-install.id" r
  IfErrors 0 read_marker
    Goto directory_rejected
  read_marker:
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${GAIA_MARKER}" directory_allowed directory_rejected

  directory_unmarked:
  IfFileExists "$INSTDIR\*.*" directory_rejected directory_allowed

  directory_rejected:
    MessageBox MB_ICONEXCLAMATION|MB_OK "Essa pasta ja contem arquivos e nao pertence a uma instalacao ${GAIA_INSTALL_NAME} reconhecida. Escolha uma pasta nova e vazia. Nenhum arquivo existente sera apagado."
    Abort
  directory_allowed:
FunctionEnd

Section "GAIA"
  ; Directory-page verification is skipped by silent installs. Check again
  ; before copying any files to prevent /S /D= from crossing channels.
  IfFileExists "$INSTDIR\gaia-install.id" 0 install_unmarked
  FileOpen $0 "$INSTDIR\gaia-install.id" r
  IfErrors 0 install_read_marker
    Abort
  install_read_marker:
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${GAIA_MARKER}" install_checked
  Abort
  install_unmarked:
  IfFileExists "$INSTDIR\*.*" 0 install_checked
  Abort
  install_checked:
  SetShellVarContext current
  SetDetailsPrint textonly
  DetailPrint "Instalando o GAIA e seus componentes..."
  SetDetailsPrint listonly
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "${APP_DIRECTORY}${SOURCE_SEPARATOR}*"
  IfErrors 0 files_ok
    MessageBox MB_OK "A copia dos arquivos falhou. Feche o GAIA e execute o instalador novamente."
    Abort
  files_ok:
  ; Electron requires these adjacent to GAIA.exe before any app code can run.
  ; Do not mark an install as complete if NSIS copied only GAIA.exe.
  IfFileExists "$INSTDIR\icudtl.dat" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources.pak" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\v8_context_snapshot.bin" 0 electron_runtime_missing
  ; These were also absent from a real-world incomplete GAIA Candidate install.
  IfFileExists "$INSTDIR\resources\component-versions.json" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\app\desktop\main.mjs" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\app\desktop\guest-wallet-session.mjs" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\app\desktop\checkout-url.mjs" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\app\desktop\preload.cjs" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\postgres\bin\initdb.exe" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\postgres\bin\pg_ctl.exe" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\postgres\bin\postgres.exe" 0 electron_runtime_missing
  IfFileExists "$INSTDIR\resources\postgres-tools\bin\pg_dump.exe" 0 electron_runtime_missing
  Goto electron_runtime_ready
  electron_runtime_missing:
    MessageBox MB_ICONSTOP|MB_OK "A instalacao nao copiou os componentes essenciais do aplicativo ou do PostgreSQL. O GAIA nao sera marcado como instalado. Reexecute um instalador completo e verificado; seus dados locais foram preservados."
    Abort
  electron_runtime_ready:
  FileOpen $0 "$INSTDIR\gaia-install.id" w
  FileWrite $0 "${GAIA_MARKER}"
  FileClose $0
  WriteUninstaller "$INSTDIR\Desinstalar ${GAIA_INSTALL_NAME}.exe"
  CreateDirectory "$SMPROGRAMS\${GAIA_INSTALL_NAME}"
  CreateShortcut "$SMPROGRAMS\${GAIA_INSTALL_NAME}\GAIA.lnk" "$INSTDIR\GAIA.exe" "" "$INSTDIR\resources\app\desktop\branding\gaia.ico"
  CreateShortcut "$DESKTOP\${GAIA_INSTALL_NAME}.lnk" "$INSTDIR\GAIA.exe" "" "$INSTDIR\resources\app\desktop\branding\gaia.ico"
  WriteRegStr HKCU "Software\${GAIA_REG_NAME}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "DisplayName" "${GAIA_INSTALL_NAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "Publisher" "David Cruner"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "DisplayVersion" "${GAIA_APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "DisplayIcon" "$INSTDIR\GAIA.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "UninstallString" '$\"$INSTDIR\Desinstalar ${GAIA_INSTALL_NAME}.exe$\"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "NoRepair" 1
SectionEnd

Function un.onInit
  FindWindow $0 "" "${GAIA_INSTALL_NAME}"
  ${If} $0 != 0
    MessageBox MB_OK "Feche o GAIA antes de desinstalar."
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  ; Refuse to remove a directory owned by the other GAIA channel,
  ; including when an uninstaller binary has been moved or invoked manually.
  IfFileExists "$INSTDIR\gaia-install.id" 0 keep_unknown
  FileOpen $0 "$INSTDIR\gaia-install.id" r
  IfErrors 0 uninstall_read_marker
    Abort
  uninstall_read_marker:
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${GAIA_MARKER}" uninstall_owned
  Abort
  uninstall_owned:
  Delete "$DESKTOP\${GAIA_INSTALL_NAME}.lnk"
  Delete "$SMPROGRAMS\${GAIA_INSTALL_NAME}\GAIA.lnk"
  RMDir "$SMPROGRAMS\${GAIA_INSTALL_NAME}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}"
  DeleteRegKey HKCU "Software\${GAIA_REG_NAME}"
  RMDir /r "$INSTDIR"
  keep_unknown:
  ; User data in APPDATA\GAIA is intentionally preserved.
SectionEnd
