# GAIA 1.8 Windows local build and smoke, independent of Vercel/GitHub runner.
# Run from a trusted Windows machine with Git, Node 24/npm 11, Python.
# Evaluation ONLY: no Stripe payments, no premium license, no commercial release.
[CmdletBinding()]
param(
  [switch] $UninstallAfterSmoke,
  [string] $ArtifactDirectory = ""
)
$ErrorActionPreference = "Stop"
if ($env:OS -ne "Windows_NT") { throw "GAIA_180_NATIVE_WINDOWS_REQUIRED" }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
Set-Location -LiteralPath $root
foreach ($name in @("git","node","npm.cmd","python")) {
  if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
    throw ("GAIA_180_BUILD_PREREQUISITE_MISSING_" + $name)
  }
}
$branch = (& git branch --show-current).Trim()
$commit = (& git rev-parse HEAD).Trim()
# CodeBuild checks out a detached HEAD. Accept it only when the AWS
# build ARN, repository branch and resolved SHA all match this exact build.
$allowedLocalBranch = "feature/gaia-1.8-aws-migration-card-stripe-20261119"
$allowedAwsBranch = "fix/gaia-18-codebuild-github-permissions-20261119"
$awsSourceAttested = (
  $env:CODEBUILD_BUILD_ARN -match '^arn:aws:codebuild:us-east-2:140802445167:build:gaia-18-windows-candidate-ohio:[a-f0-9-]+
$version = [string](Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
if ($version -ne "1.8.0") { throw "GAIA_180_PACKAGE_VERSION_REQUIRED" }
$dirty = & git -c core.filemode=false status --porcelain --untracked-files=normal
if ($LASTEXITCODE -ne 0 -or $dirty) { throw "GAIA_180_CLEAN_SOURCE_REQUIRED" }

if (-not $ArtifactDirectory) {
  $ArtifactDirectory = Join-Path $root "artifacts\windows-1.8"
}
New-Item -ItemType Directory -Force -Path $ArtifactDirectory | Out-Null
$ArtifactDirectory = [IO.Path]::GetFullPath($ArtifactDirectory)
$report = Join-Path $ArtifactDirectory ("GAIA-1.6-local-smoke-" + $commit.Substring(0,12) + ".json")
$smoke = Join-Path $PSScriptRoot "homologar-gaia-sem-actions.ps1"
if (-not (Test-Path -LiteralPath $smoke -PathType Leaf)) {
  throw "GAIA_180_SMOKE_SCRIPT_MISSING"
}
$opts=@("-NoProfile","-ExecutionPolicy","Bypass","-File",$smoke,
        "-BuildFromSource","-AllowUnsignedCandidate","-ReportPath",$report)
if ($UninstallAfterSmoke) { $opts += "-UninstallAfterSmoke" }
& powershell.exe @opts
if ($LASTEXITCODE -ne 0) { throw "GAIA_180_BUILD_OR_SMOKE_FAILED" }
if (-not (Test-Path -LiteralPath $report -PathType Leaf)) {
  throw "GAIA_180_SMOKE_REPORT_MISSING"
}
$validation = Get-Content -LiteralPath $report -Raw | ConvertFrom-Json
if ($validation.sourceCommit -ne $commit -or
    $validation.smokePassed -ne $true -or
    $validation.installed -ne $true -or
    $validation.windowsExecutionValidated -ne $true -or
    $validation.commercialReleaseApproved -ne $false) {
  throw "GAIA_180_TEST_REPORT_NOT_APPROVED"
}
$name = "gaia-1.8.0-candidate-$($commit.Substring(0,12))-windows-x64.exe"
$exe = Join-Path $root $name
$manifest = "$exe.build.json"
if (-not (Test-Path -LiteralPath $exe -PathType Leaf) -or
    -not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
  throw "GAIA_180_EXECUTABLE_OR_MANIFEST_MISSING"
}
$meta = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
$hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
if ($meta.sourceCommit -ne $commit -or
    $meta.sha256 -ne $hash -or
    $hash -ne ([string]$validation.installerSha256).ToLowerInvariant()) {
  throw "GAIA_180_EXECUTABLE_HASH_MISMATCH"
}
$outExe = Join-Path $ArtifactDirectory $name
if (Test-Path -LiteralPath $outExe) { throw "GAIA_180_ARTIFACT_EXISTS_NO_OVERWRITE" }
Copy-Item -LiteralPath $exe -Destination $outExe -ErrorAction Stop
Copy-Item -LiteralPath $manifest -Destination "$outExe.build.json" -ErrorAction Stop
Set-Content -LiteralPath "$outExe.sha256" -Value ("$hash  $name") -Encoding ASCII
$summary = [ordered]@{
  schema = "gaia.windows.candidate1.8.local.v1"
  version = "1.8.0"
  sourceCommit = $commit
  artifact = $name
  sha256 = $hash
  signed = [bool]$validation.signed
  nativeSmokePassed = $true
  stripeCommercialBillingApproved = $false
  premiumLicenseApproved = $false
  readyForWixCommercialRelease = $false
}
$summaryPath = Join-Path $ArtifactDirectory "$name.validation.json"
$summary | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $summaryPath -Encoding UTF8
Write-Host ("GAIA_180_LOCAL_EXE_SMOKE_PASS " + $name)
Write-Host ("Evaluation artifacts at " + $ArtifactDirectory)
Write-Host "GAIA_180_NO_COMMERCIAL_BILLING_APPROVAL"
 -and
  $env:CODEBUILD_SOURCE_VERSION -eq $allowedAwsBranch -and
  $env:CODEBUILD_RESOLVED_SOURCE_VERSION -eq $commit -and
  $commit -match "^[a-f0-9]{40}$"
)
$approvedBranch = (
  $branch -eq $allowedLocalBranch -or
  ($awsSourceAttested -and ($branch -eq "" -or $branch -eq $allowedAwsBranch))
)
if ($LASTEXITCODE -ne 0 -or -not $approvedBranch -or
    $commit -notmatch "^[a-f0-9]{40}$") {
  throw "GAIA_180_CHECKOUT_SOURCE_BRANCH_REQUIRED"
}
$version = [string](Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
if ($version -ne "1.8.0") { throw "GAIA_180_PACKAGE_VERSION_REQUIRED" }
$dirty = & git -c core.filemode=false status --porcelain --untracked-files=normal
if ($LASTEXITCODE -ne 0 -or $dirty) { throw "GAIA_180_CLEAN_SOURCE_REQUIRED" }

if (-not $ArtifactDirectory) {
  $ArtifactDirectory = Join-Path $root "artifacts\windows-1.8"
}
New-Item -ItemType Directory -Force -Path $ArtifactDirectory | Out-Null
$ArtifactDirectory = [IO.Path]::GetFullPath($ArtifactDirectory)
$report = Join-Path $ArtifactDirectory ("GAIA-1.6-local-smoke-" + $commit.Substring(0,12) + ".json")
$smoke = Join-Path $PSScriptRoot "homologar-gaia-sem-actions.ps1"
if (-not (Test-Path -LiteralPath $smoke -PathType Leaf)) {
  throw "GAIA_180_SMOKE_SCRIPT_MISSING"
}
$opts=@("-NoProfile","-ExecutionPolicy","Bypass","-File",$smoke,
        "-BuildFromSource","-AllowUnsignedCandidate","-ReportPath",$report)
if ($UninstallAfterSmoke) { $opts += "-UninstallAfterSmoke" }
& powershell.exe @opts
if ($LASTEXITCODE -ne 0) { throw "GAIA_180_BUILD_OR_SMOKE_FAILED" }
if (-not (Test-Path -LiteralPath $report -PathType Leaf)) {
  throw "GAIA_180_SMOKE_REPORT_MISSING"
}
$validation = Get-Content -LiteralPath $report -Raw | ConvertFrom-Json
if ($validation.sourceCommit -ne $commit -or
    $validation.smokePassed -ne $true -or
    $validation.installed -ne $true -or
    $validation.windowsExecutionValidated -ne $true -or
    $validation.commercialReleaseApproved -ne $false) {
  throw "GAIA_180_TEST_REPORT_NOT_APPROVED"
}
$name = "gaia-1.8.0-candidate-$($commit.Substring(0,12))-windows-x64.exe"
$exe = Join-Path $root $name
$manifest = "$exe.build.json"
if (-not (Test-Path -LiteralPath $exe -PathType Leaf) -or
    -not (Test-Path -LiteralPath $manifest -PathType Leaf)) {
  throw "GAIA_180_EXECUTABLE_OR_MANIFEST_MISSING"
}
$meta = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
$hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash.ToLowerInvariant()
if ($meta.sourceCommit -ne $commit -or
    $meta.sha256 -ne $hash -or
    $hash -ne ([string]$validation.installerSha256).ToLowerInvariant()) {
  throw "GAIA_180_EXECUTABLE_HASH_MISMATCH"
}
$outExe = Join-Path $ArtifactDirectory $name
if (Test-Path -LiteralPath $outExe) { throw "GAIA_180_ARTIFACT_EXISTS_NO_OVERWRITE" }
Copy-Item -LiteralPath $exe -Destination $outExe -ErrorAction Stop
Copy-Item -LiteralPath $manifest -Destination "$outExe.build.json" -ErrorAction Stop
Set-Content -LiteralPath "$outExe.sha256" -Value ("$hash  $name") -Encoding ASCII
$summary = [ordered]@{
  schema = "gaia.windows.candidate1.8.local.v1"
  version = "1.8.0"
  sourceCommit = $commit
  artifact = $name
  sha256 = $hash
  signed = [bool]$validation.signed
  nativeSmokePassed = $true
  stripeCommercialBillingApproved = $false
  premiumLicenseApproved = $false
  readyForWixCommercialRelease = $false
}
$summaryPath = Join-Path $ArtifactDirectory "$name.validation.json"
$summary | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $summaryPath -Encoding UTF8
Write-Host ("GAIA_180_LOCAL_EXE_SMOKE_PASS " + $name)
Write-Host ("Evaluation artifacts at " + $ArtifactDirectory)
Write-Host "GAIA_180_NO_COMMERCIAL_BILLING_APPROVAL"
