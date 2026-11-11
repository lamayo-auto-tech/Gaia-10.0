$ErrorActionPreference = 'Stop'
$installer = Join-Path $PSScriptRoot '..\executavel-versao-final-1.exe'
$reportDir = Join-Path $PSScriptRoot '..\artifacts\windows-trust'
New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
$signature = Get-AuthenticodeSignature -LiteralPath $installer
$report = [ordered]@{ file='executavel-versao-final-1.exe'; sha256=(Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLower(); signatureStatus=$signature.Status.ToString(); defenderScan='unavailable'; checkedAt=(Get-Date).ToUniversalTime().ToString('o') }
try {
  $status = Get-MpComputerStatus -ErrorAction Stop
  if ($status.AntivirusEnabled) {
    Start-MpScan -ScanType CustomScan -ScanPath $installer -ErrorAction Stop
    $fullPath = [IO.Path]::GetFullPath($installer)
    $threats = @(Get-MpThreatDetection -ErrorAction Stop | Where-Object { @($_.Resources | Where-Object { $_.IndexOf($fullPath, [StringComparison]::OrdinalIgnoreCase) -ge 0 }).Count -gt 0 })
    $report.defenderScan = if ($threats.Count -gt 0) { 'detection-requires-review' } else { 'completed-with-no-recorded-detection' }
  }
} catch {
  # Hosted runners may not have Defender enabled. Do not turn this into a passed scan.
  $report.defenderScan = 'unavailable'
}
$report | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $reportDir 'report.json') -Encoding UTF8
if ($report.defenderScan -eq 'detection-requires-review') { throw 'WINDOWS_PACKAGE_DETECTION_REQUIRES_REVIEW' }
if ($env:GAIA_SIGN_CERT_SHA1 -and $signature.Status -ne 'Valid') { throw 'WINDOWS_SIGNATURE_NOT_VALID' }
