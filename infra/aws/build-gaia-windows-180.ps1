# CodeBuild executor: no customer billing, no production EXE publication.
$ErrorActionPreference="Stop"
$root=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
Set-Location -LiteralPath $root
if ($env:OS -ne "Windows_NT") { throw "GAIA_AWS_BUILD_REQUIRES_WINDOWS" }
. (Join-Path $PSScriptRoot "bootstrap-gaia-node24.ps1")
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  throw "GAIA_CODEBUILD_PYTHON_REQUIRED"
}
$package=Get-Content "package.json" -Raw | ConvertFrom-Json
if ($package.version -ne "1.8.0") { throw "GAIA_CODEBUILD_VERSION_MISMATCH" }
$env:GAIA_WINDOWS_BUILD_CHANNEL="candidate"
$env:GAIA_CANDIDATE_COMMERCE_PREVIEW="false"
$env:VITE_GAIA_COMMERCE_ENABLED="false"
$env:VITE_GAIA_COMMERCE_CHECKOUT_ENABLED="false"
$env:VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED="false"
$env:VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED="false"
$env:GAIA_WALLET_CHECKOUT_ENABLED="false"
$env:GAIA_WALLET_LICENSE_ENABLED="false"
$env:ELECTRON_SKIP_BINARY_DOWNLOAD="1"
& npm.cmd ci --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw "GAIA_CODEBUILD_NPM_CI_FAILED" }
try {
  & (Join-Path $PSScriptRoot "..\..\scripts\windows\compilar-gaia-1.8.ps1")
  if ($LASTEXITCODE -ne 0) { throw "GAIA_CODEBUILD_WINDOWS_SMOKE_FAILED" }
} catch {
  # Only report the source filename, line and error classification, never
  # argument values, environment variables or arbitrary exception text.
  $info = $_.InvocationInfo
  $file = if ($info -and $info.ScriptName) { [IO.Path]::GetFileName($info.ScriptName) } else { "unknown" }
  $line = if ($info) { $info.ScriptLineNumber } else { 0 }
  Write-Host ("GAIA_CODEBUILD_FAILURE location={0}:{1} category={2}" -f $file,$line,$_.CategoryInfo.Category)
  throw
}
Write-Host "GAIA_AWS_WINDOWS_CANDIDATE_BUILT_NOT_COMMERCIALLY_APPROVED"
