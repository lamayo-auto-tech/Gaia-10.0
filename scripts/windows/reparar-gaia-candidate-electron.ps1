# GAIA Candidate Electron runtime repair for Windows PowerShell 5.1.
# Restores only missing official Electron 45.2.3 runtime files.
# Never edits GAIA.exe, %APPDATA%\GAIA, credentials, PostgreSQL, or user profiles.
[CmdletBinding()]
param([switch] $Repair)
$ErrorActionPreference = 'Stop'
$installed = Join-Path $env:LOCALAPPDATA 'Programs\GAIA Candidate'
$exe = Join-Path $installed 'GAIA.exe'
$manifest = Join-Path $installed 'resources\component-versions.json'
$expectedVersion = '45.2.3'
$expectedSha256 = '489cd061908e697394b004298bf5ffd345c935d10e8ca197ba819f019ab2dec0'
$uri = 'https://github.com/electron/electron/releases/download/v45.2.3/electron-v45.2.3-win32-x64.zip'

if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
  throw 'GAIA_CANDIDATE_EXE_NOT_FOUND'
}
$markerPath = Join-Path $installed 'gaia-install.id'
if ((Test-Path -LiteralPath $markerPath -PathType Leaf) -and
    ((Get-Content -LiteralPath $markerPath -Raw).Trim() -ne 'br.gaia.desktop.candidate')) {
  throw 'GAIA_CANDIDATE_INSTALL_MARKER_MISMATCH'
}
if (-not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
  throw 'GAIA_COMPONENT_VERSION_MANIFEST_MISSING_NO_REPAIR'
}
$components = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
if ([string]$components.electron -ne $expectedVersion) {
  throw 'GAIA_ELECTRON_VERSION_MISMATCH_NO_REPAIR'
}
$required = @('icudtl.dat','resources.pak','v8_context_snapshot.bin')
$missing = @($required | Where-Object { -not (Test-Path -LiteralPath (Join-Path $installed $_) -PathType Leaf) })
Write-Host ('GAIA Candidate: ' + $exe)
Write-Host ('Electron version: ' + $expectedVersion)
Write-Host ('Missing essential runtime files: ' + $missing.Count)
foreach ($item in $missing) { Write-Host ('  - ' + $item) }
if (-not $Repair) {
  Write-Host 'MODO LEITURA: nenhuma alteracao foi feita.'
  Write-Host 'Para restaurar apenas arquivos ausentes, execute novamente com -Repair.'
  return
}
if ($missing.Count -eq 0) {
  Write-Host 'Os tres arquivos essenciais estao presentes. Nenhum arquivo foi alterado.'
  return
}
$tmp = Join-Path $env:TEMP ('GAIA-Electron-Runtime-Repair-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp -Force | Out-Null
$zip = Join-Path $tmp 'electron-official.zip'
$unpacked = Join-Path $tmp 'unpacked'
try {
  Write-Host 'Baixando runtime oficial do Electron para verificacao de integridade...'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri $uri -OutFile $zip -UseBasicParsing -MaximumRedirection 5
  $actualHash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actualHash -ne $expectedSha256) {
    throw 'GAIA_ELECTRON_OFFICIAL_ZIP_SHA256_MISMATCH_NO_REPAIR'
  }
  Write-Host 'SHA-256 do pacote oficial conferido.'
  Expand-Archive -LiteralPath $zip -DestinationPath $unpacked
  # Validate the complete extracted source before writing any files.
  foreach ($item in $required) {
    $source = Join-Path $unpacked $item
    $info = Get-Item -LiteralPath $source -ErrorAction SilentlyContinue
    if (-not $info -or $info.PSIsContainer -or $info.Length -lt 65536) {
      throw ('GAIA_OFFICIAL_ELECTRON_ASSET_INVALID_' + $item)
    }
  }
  $copied = New-Object 'System.Collections.Generic.List[string]'
  # Restore missing files from the SHA-256-verified Electron archive. Do not
  # overwrite GAIA.exe, existing files, local profiles, or app resources.
  foreach ($item in @(Get-ChildItem -LiteralPath $unpacked -File)) {
    if ($item.Name -eq 'electron.exe') { continue }
    $destination = Join-Path $installed $item.Name
    if (Test-Path -LiteralPath $destination) { continue }
    Copy-Item -LiteralPath $item.FullName -Destination $destination -ErrorAction Stop
    $copied.Add($item.Name)
  }
  $sourceLocales = Join-Path $unpacked 'locales'
  $installedLocales = Join-Path $installed 'locales'
  if (Test-Path -LiteralPath $sourceLocales -PathType Container) {
    if (-not (Test-Path -LiteralPath $installedLocales)) {
      New-Item -ItemType Directory -Path $installedLocales -Force | Out-Null
    }
    foreach ($item in @(Get-ChildItem -LiteralPath $sourceLocales -File -Filter '*.pak')) {
      $destination = Join-Path $installedLocales $item.Name
      if (Test-Path -LiteralPath $destination) { continue }
      Copy-Item -LiteralPath $item.FullName -Destination $destination -ErrorAction Stop
      $copied.Add('locales/' + $item.Name)
    }
  }
  foreach ($item in $required) {
    $destination = Join-Path $installed $item
    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
      throw ('GAIA_ELECTRON_REPAIR_INCOMPLETE_' + $item)
    }
  }
  Write-Host ('Arquivos oficiais restaurados, sem substituir arquivos existentes: ' + $copied.Count)
  Write-Host 'GAIA_ELECTRON_RUNTIME_REPAIRED; o aplicativo AINDA precisa passar pelo teste de abertura.'
} finally {
  # Only remove the unique temporary directory made by this script.
  if (Test-Path -LiteralPath $tmp) {
    Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}
