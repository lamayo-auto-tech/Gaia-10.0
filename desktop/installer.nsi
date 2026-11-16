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
Name "${GAIA_INSTALL_NAME}"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\Programs\${GAIA_INSTALL_NAME}"
InstallDirRegKey HKCU "Software\${GAIA_REG_NAME}" "InstallDir"
RequestExecutionLevel user
SetCompressor lzma
SetCompressorDictSize 32
VIProductVersion "1.4.0.0"
VIAddVersionKey "ProductName" "${GAIA_INSTALL_NAME}"
VIAddVersionKey "FileDescription" "Instalador GAIA para Windows"
VIAddVersionKey "FileVersion" "1.4.0"
VIAddVersionKey "ProductVersion" "1.4.0"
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
FunctionEnd

Function .onVerifyInstDir
  ; Never permit one channel to overwrite the other's directory,
  ; even if the user manually selects a different install path.
  IfFileExists "$INSTDIR\gaia-install.id" 0 directory_unmarked
  FileOpen $0 "$INSTDIR\gaia-install.id" r
  IfErrors 0 read_marker
    Abort
  read_marker:
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${GAIA_MARKER}" allowed
  Abort
  directory_unmarked:
  IfFileExists "$INSTDIR\*.*" 0 allowed
  Abort
  allowed:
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
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}" "DisplayVersion" "1.4.0"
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
  Delete "$DESKTOP\${GAIA_INSTALL_NAME}.lnk"
  Delete "$SMPROGRAMS\${GAIA_INSTALL_NAME}\GAIA.lnk"
  RMDir "$SMPROGRAMS\${GAIA_INSTALL_NAME}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GAIA_REG_NAME}"
  DeleteRegKey HKCU "Software\${GAIA_REG_NAME}"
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
  RMDir /r "$INSTDIR"
  keep_unknown:
  ; User data in APPDATA\GAIA is intentionally preserved.
SectionEnd
