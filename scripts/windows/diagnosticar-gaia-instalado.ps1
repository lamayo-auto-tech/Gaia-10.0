# GAIA Windows 10/11 diagnostic without GitHub Actions, Git, Node or admin privileges.
# Uses a new disposable profile; NEVER opens, copies, writes to or deletes %APPDATA%\GAIA.
[CmdletBinding()]
param(
  [int] $TimeoutSeconds = 90
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'GAIA_WINDOWS_REQUIRED' }
if ($TimeoutSeconds -lt 10 -or $TimeoutSeconds -gt 300) { throw 'GAIA_TIMEOUT_INVALID' }
$exe = Join-Path $env:LOCALAPPDATA 'Programs\GAIA\GAIA.exe'
if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
  throw 'GAIA_STABLE_EXECUTABLE_NOT_FOUND'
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
  source = 'installed-stable-executable'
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
