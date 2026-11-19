# GAIA Windows 1.5.0 Candidate: independent, read-only integrity check.
# Does not execute the EXE, install software, modify user data or enable payments.
# PowerShell 5.1+/7 on Windows 10/11. No Node.js, Git or administrator required.
[CmdletBinding()]
param(
  [string] $InstallerPath = "",
  [switch] $Download,
  [string] $ReportPath = ""
)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if ($env:OS -ne "Windows_NT") { throw "GAIA_CHECK_REQUIRES_WINDOWS" }
$artifact = "gaia-1.5.0-candidate-4acc0c40601c-windows-x64.exe"
$sourceCommit = "4acc0c40601c502d97b6a6a235f4e1301342e95d"
$expectedBytes = [long]156887334
$expectedSha = "49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c"
$downloadUrl = "https://xxd0pxdalras0ymh.public.blob.vercel-storage.com/gaia/windows/1.5.0/49abc33b7603ebbd/$artifact?download=1"

if ([string]::IsNullOrWhiteSpace($InstallerPath)) {
  $InstallerPath = Join-Path ([Environment]::GetFolderPath("UserProfile")) ("Downloads\" + $artifact)
}
$InstallerPath = [IO.Path]::GetFullPath($InstallerPath)
if ([IO.Path]::GetFileName($InstallerPath) -cne $artifact) {
  throw "GAIA_CHECK_UNEXPECTED_INSTALLER_NAME"
}
if ($Download) {
  # Never replace an existing download, even if its contents are invalid.
  if (Test-Path -LiteralPath $InstallerPath) {
    throw "GAIA_CHECK_DOWNLOAD_ALREADY_EXISTS"
  }
  $folder = Split-Path -Parent $InstallerPath
  if (-not (Test-Path -LiteralPath $folder -PathType Container)) {
    throw "GAIA_CHECK_DOWNLOAD_DIRECTORY_MISSING"
  }
  $temp = Join-Path $folder (".gaia-verify-" + [guid]::NewGuid().ToString("N") + ".part")
  try {
    Invoke-WebRequest -Uri $downloadUrl -OutFile $temp -MaximumRedirection 2
    if ((Get-Item -LiteralPath $temp).Length -ne $expectedBytes) {
      throw "GAIA_CHECK_DOWNLOAD_SIZE_MISMATCH"
    }
    if ((Get-FileHash -LiteralPath $temp -Algorithm SHA256).Hash.ToLowerInvariant() -cne $expectedSha) {
      throw "GAIA_CHECK_DOWNLOAD_HASH_MISMATCH"
    }
    if (Test-Path -LiteralPath $InstallerPath) {
      throw "GAIA_CHECK_DOWNLOAD_ALREADY_EXISTS"
    }
    Move-Item -LiteralPath $temp -Destination $InstallerPath
  } finally {
    if (Test-Path -LiteralPath $temp) {
      Remove-Item -LiteralPath $temp -Force
    }
  }
}
if (-not (Test-Path -LiteralPath $InstallerPath -PathType Leaf)) {
  throw "GAIA_CHECK_INSTALLER_NOT_FOUND"
}
$actualBytes = (Get-Item -LiteralPath $InstallerPath).Length
if ($actualBytes -ne $expectedBytes) {
  throw "GAIA_CHECK_INSTALLER_SIZE_MISMATCH"
}
$actualSha = (Get-FileHash -LiteralPath $InstallerPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actualSha -cne $expectedSha) {
  throw "GAIA_CHECK_INSTALLER_HASH_MISMATCH"
}
$authenticode = Get-AuthenticodeSignature -LiteralPath $InstallerPath
$signatureStatus = [string]$authenticode.Status
$report = [ordered]@{
  schema = "gaia.windows.candidate-integrity.v1"
  version = "1.5.0"
  channel = "evaluation"
  sourceCommit = $sourceCommit
  artifact = $artifact
  sizeBytes = $actualBytes
  sha256 = $actualSha
  sizeValidated = $true
  sha256Validated = $true
  signatureStatus = $signatureStatus
  signedAndTrusted = ($signatureStatus -eq "Valid")
  nativeExecutionValidated = $false
  commercialReleaseApproved = $false
  paymentsEnabled = $false
  checkedAtUtc = (Get-Date).ToUniversalTime().ToString("o")
}
if (-not [string]::IsNullOrWhiteSpace($ReportPath)) {
  $ReportPath = [IO.Path]::GetFullPath($ReportPath)
  $parent = Split-Path -Parent $ReportPath
  if (-not (Test-Path -LiteralPath $parent -PathType Container)) {
    throw "GAIA_CHECK_REPORT_DIRECTORY_MISSING"
  }
  $report | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath $ReportPath -Encoding UTF8
}
Write-Host "GAIA_WINDOWS_1_5_DOWNLOAD_SHA256_PASS"
Write-Host ("Arquivo: " + $InstallerPath)
Write-Host ("SHA-256: " + $actualSha)
Write-Host ("Assinatura: " + $signatureStatus)
Write-Warning "Integridade do download confirmada. Nao comprova instalacao, assinatura, pagamentos ou funcionamento nativo do GAIA."
if ($ReportPath) { Write-Host ("Relatorio: " + $ReportPath) }
