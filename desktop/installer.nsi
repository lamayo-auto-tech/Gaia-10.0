Unicode true
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
Name "GAIA"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\Programs\GAIA"
InstallDirRegKey HKCU "Software\GAIA" "InstallDir"
RequestExecutionLevel user
SetCompressor lzma
SetCompressorDictSize 32
VIProductVersion "1.4.0.0"
VIAddVersionKey "ProductName" "GAIA"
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
!define MUI_WELCOMEPAGE_TITLE "Bem-vindo ao GAIA"
!define MUI_WELCOMEPAGE_TEXT "Seu centro de campanhas, ideias e resultados.$\r$\n$\r$\nCriado por David Cruner.$\r$\n$\r$\nO instalador inclui os componentes necessarios. Feche o GAIA antes de atualizar. Seus dados serao preservados."
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\GAIA.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir GAIA"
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
  FindWindow $0 "" "GAIA"
  ${If} $0 != 0
    MessageBox MB_OK "Feche o GAIA antes de instalar ou atualizar. Seus dados serao preservados."
    Abort
  ${EndIf}
FunctionEnd

Function .onVerifyInstDir
  IfFileExists "$INSTDIR\gaia-install.id" allowed
  IfFileExists "$INSTDIR\*.*" 0 allowed
  Abort
  allowed:
FunctionEnd

Section "GAIA"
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
  FileWrite $0 "br.gaia.desktop"
  FileClose $0
  WriteUninstaller "$INSTDIR\Desinstalar GAIA.exe"
  CreateDirectory "$SMPROGRAMS\GAIA"
  CreateShortcut "$SMPROGRAMS\GAIA\GAIA.lnk" "$INSTDIR\GAIA.exe" "" "$INSTDIR\resources\app\desktop\branding\gaia.ico"
  CreateShortcut "$DESKTOP\GAIA.lnk" "$INSTDIR\GAIA.exe" "" "$INSTDIR\resources\app\desktop\branding\gaia.ico"
  WriteRegStr HKCU "Software\GAIA" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "DisplayName" "GAIA"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "Publisher" "David Cruner"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "DisplayVersion" "1.4.0"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "DisplayIcon" "$INSTDIR\GAIA.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "UninstallString" '$\"$INSTDIR\Desinstalar GAIA.exe$\"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA" "NoRepair" 1
SectionEnd

Function un.onInit
  FindWindow $0 "" "GAIA"
  ${If} $0 != 0
    MessageBox MB_OK "Feche o GAIA antes de desinstalar."
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\GAIA.lnk"
  Delete "$SMPROGRAMS\GAIA\GAIA.lnk"
  RMDir "$SMPROGRAMS\GAIA"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GAIA"
  DeleteRegKey HKCU "Software\GAIA"
  IfFileExists "$INSTDIR\gaia-install.id" 0 keep_unknown
  RMDir /r "$INSTDIR"
  keep_unknown:
  ; User data in APPDATA\GAIA is intentionally preserved.
SectionEnd
