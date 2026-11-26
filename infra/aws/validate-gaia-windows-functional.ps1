# AWS-only, isolated Windows functional validation. No production publication or billing.
$ErrorActionPreference = "Stop"
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
Set-Location -LiteralPath $root
if ($env:OS -ne "Windows_NT") { throw "GAIA_AWS_BUILD_REQUIRES_WINDOWS" }
if ($env:CODEBUILD_BUILD_ID -notmatch "^gaia-18-windows-candidate(?:-ohio)?:[a-f0-9-]{36}$") { throw "GAIA_AWS_CANDIDATE_EXECUTOR_REQUIRED" }
$head = (& git rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $head -ne $env:CODEBUILD_RESOLVED_SOURCE_VERSION) { throw "GAIA_SOURCE_MISMATCH" }
# Keep the bootstrap and every dependent command inside one PowerShell invocation.
# The CodeBuild wrapper otherwise serializes read-only automatic variables.
. (Join-Path $PSScriptRoot "bootstrap-gaia-node24.ps1")
$env:ELECTRON_SKIP_BINARY_DOWNLOAD = "1"
$env:GAIA_WINDOWS_BUILD_CHANNEL = "candidate"
$env:GAIA_CANDIDATE_COMMERCE_PREVIEW = "false"
$env:VITE_GAIA_COMMERCE_ENABLED = "false"
$env:VITE_GAIA_COMMERCE_CHECKOUT_ENABLED = "false"
$env:VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED = "false"
$env:VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED = "false"
$env:GAIA_WALLET_CHECKOUT_ENABLED = "false"
$env:GAIA_WALLET_LICENSE_ENABLED = "false"
foreach ($cmd in @(
  @("ci","--no-audit","--no-fund"),
  @("run","functional:prepare"),
  @("exec","--offline","--","playwright","install","chromium"),
  @("run","build")
)) {
  & npm.cmd @cmd
  if ($LASTEXITCODE -ne 0) { throw ("GAIA_VALIDATION_PREPARATION_FAILED_" + $cmd[0]) }
}
& node --test --test-concurrency=1 tests/functional/native-recovery.test.mjs tests/functional/metric-observations.test.mjs tests/functional/inventory.test.mjs tests/functional/destinations.test.mjs tests/functional/released-upgrade.test.mjs tests/functional/additional-native-ui.test.mjs tests/functional/gaia-update-and-password-recovery.test.mjs
if ($LASTEXITCODE -ne 0) { throw "GAIA_FUNCTIONAL_VALIDATION_FAILED" }
Write-Host "GAIA_FUNCTIONAL_VALIDATION_PASSED_NO_RELEASE_APPROVAL"
