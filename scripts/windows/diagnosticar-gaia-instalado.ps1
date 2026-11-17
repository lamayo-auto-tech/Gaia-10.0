# GAIA Windows 10/11 diagnostic without GitHub Actions, Git, Node or admin privileges.
# Uses a new disposable profile; NEVER opens, copies, writes to or deletes %APPDATA%\GAIA.
[CmdletBinding()]
param(
  [int] $TimeoutSeconds = 90,
  [string] $ExecutablePath = ""
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'GAIA_WINDOWS_REQUIRED' }
if ($TimeoutSeconds -lt 10 -or $TimeoutSeconds -gt 300) { throw 'GAIA_TIMEOUT_INVALID' }
# Resolve an installed GAIA executable without assuming one fixed install directory.
# Never treat a setup/installer package as the installed GAIA.exe.
function Resolve-GaiaExecutable {
  param([string] $RequestedPath)
  if ($RequestedPath) {
    $resolved = [IO.Path]::GetFullPath($RequestedPath)
    if ([IO.Path]::GetFileName($resolved) -ine 'GAIA.exe') {
      throw 'GAIA_EXECUTABLE_MUST_BE_GAIA_EXE_NOT_INSTALLER'
    }
    if (-not (Test-Path -LiteralPath $resolved -PathType Leaf)) {
      throw 'GAIA_EXECUTABLE_PATH_DOES_NOT_EXIST'
    }
    return $resolved
  }
  $candidates = New-Object 'System.Collections.Generic.List[string]'
  foreach ($root in @($env:LOCALAPPDATA, $env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:USERPROFILE)) {
    if (-not $root) { continue }
    foreach ($suffix in @(
      'Programs\GAIA\GAIA.exe', 'Programs\GAIA Candidate\GAIA.exe',
      'GAIA\GAIA.exe', 'GAIA Candidate\GAIA.exe',
      'Desktop\GAIA.exe', 'Downloads\GAIA.exe'
    )) {
      $candidates.Add((Join-Path $root $suffix))
    }
  }
  foreach ($path in $candidates) {
    if (Test-Path -LiteralPath $path -PathType Leaf) { return $path }
  }
  # Windows Start Menu/Desktop shortcuts are reliable when NSIS chose a custom install folder.
  $shortcutFolders = @(
    (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'),
    (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs'),
    (Join-Path $env:USERPROFILE 'Desktop'),
    (Join-Path $env:PUBLIC 'Desktop')
  )
  try {
    $shell = New-Object -ComObject WScript.Shell
    foreach ($folder in $shortcutFolders) {
      if (-not $folder -or -not (Test-Path -LiteralPath $folder)) { continue }
      foreach ($shortcut in @(Get-ChildItem -LiteralPath $folder -Filter '*GAIA*.lnk' -File -Recurse -ErrorAction SilentlyContinue)) {
        $target = $shell.CreateShortcut($shortcut.FullName).TargetPath
        if ($target -and [IO.Path]::GetFileName($target) -ieq 'GAIA.exe' -and (Test-Path -LiteralPath $target -PathType Leaf)) {
          return $target
        }
      }
    }
  } catch {
    # Shortcut lookup is optional, never prevents an explicit path from working.
  }
  # Per-user/uninstall registration is another non-destructive lookup.
  foreach ($registry in @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  )) {
    foreach ($key in @(Get-ChildItem -Path $registry -ErrorAction SilentlyContinue)) {
      try {
        $entry = Get-ItemProperty -LiteralPath $key.PSPath -ErrorAction Stop
        if ($entry.DisplayName -notmatch '^GAIA( Candidate)?(\b|$)') { continue }
        if ($entry.InstallLocation) {
          $candidate = Join-Path ([string]$entry.InstallLocation) 'GAIA.exe'
          if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
        }
      } catch { continue }
    }
  }
  return $null
}
$exe = Resolve-GaiaExecutable -RequestedPath $ExecutablePath
if (-not $exe) {
  throw 'GAIA_EXECUTABLE_NOT_FOUND_CHECK_SHORTCUT_TARGET_OR_USE_EXECUTABLEPATH'
}
$installedFolder = Split-Path -Parent $exe
# File metadata only; no private database values, SQL, configuration or credentials.
$electronRuntime = @{}
foreach ($name in @('icudtl.dat', 'resources.pak', 'v8_context_snapshot.bin')) {
  $path = Join-Path $installedFolder $name
  $asset = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
  $length = 0
  if ($asset -and -not $asset.PSIsContainer) { $length = [int64]$asset.Length }
  $electronRuntime[$name] = [ordered]@{
    present = [bool]($asset -and -not $asset.PSIsContainer)
    sizeBytes = $length
  }
}
$probeProfile = Join-Path $env:TEMP ('GAIA-Startup-Probe-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $probeProfile | Out-Null
$diagnostic = Join-Path $probeProfile 'diagnostico-inicializacao.json'
# Observe ports opened after launch; only a working GAIA HTTP readiness endpoint counts as PASS.
function Get-LocalListenPorts {
  $cmd = Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue
  if (-not $cmd) { return @() }
  $values = @(Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -gt 1024 } |
    Select-Object -ExpandProperty LocalPort -Unique)
  return $values
}
$initialPorts = @(Get-LocalListenPorts)
$process = Start-Process -FilePath $exe -ArgumentList @("--user-data-dir=`"$probeProfile`"") -PassThru
$result = [ordered]@{
  schema = 'gaia.windows.startup-probe.v1'
  source = 'installed-gaia-executable'
  executablePath = $exe
  electronRuntime = $electronRuntime
  exitCode = $null
  profileIsolation = 'temporary'
  originalProfileUntouched = $true
  outcome = 'INCONCLUSIVE'
  version = $null
  stage = $null
  operation = $null
  failureKind = $null
  sqlState = $null
  diagnosticCode = $null
  schemaVersion = $null
  postgresInitialized = $false
}
$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 2
  if (Test-Path -LiteralPath $diagnostic -PathType Leaf) {
    try {
      $data = Get-Content -LiteralPath $diagnostic -Raw | ConvertFrom-Json
      $result.outcome = 'STARTUP_FAILED'
      $result.version = $data.version
      $result.stage = $data.stage
      $result.operation = $data.operation
      $result.failureKind = $data.failureKind
      $result.sqlState = $data.sqlState
      $result.diagnosticCode = $data.code
    } catch {
      $result.outcome = 'DIAGNOSTIC_UNREADABLE'
    }
    break
  }
  $process.Refresh()
  if ($process.HasExited) {
    $result.outcome = 'PROCESS_EXITED'
    $result.exitCode = $process.ExitCode
    break
  }
  $newPorts = @(Get-LocalListenPorts | Where-Object { $initialPorts -notcontains $_ })
  foreach ($port in $newPorts) {
    try {
      $uri = 'http://127.0.0.1:' + $port + '/api/v1/health/ready'
      $health = Invoke-RestMethod -Uri $uri -Method Get -TimeoutSec 2
      if ($health -and $health.schema_version -match '^[0-9]{4}$') {
        $result.outcome = 'STARTUP_READY'
        $result.schemaVersion = $health.schema_version
        break
      }
    } catch {
      # Other local services and PostgreSQL do not expose the GAIA HTTP endpoint.
    }
  }
  if ($result.outcome -eq 'STARTUP_READY') { break }
}
$result.postgresInitialized = Test-Path -LiteralPath (Join-Path $probeProfile 'postgres\PG_VERSION') -PathType Leaf
$result | ConvertTo-Json -Depth 3
Write-Host 'Perfil original preservado. Feche a janela do GAIA de teste normalmente, se ainda estiver aberta.'
Write-Host 'O perfil temporario de teste nao foi excluido para permitir verificacao posterior.'
