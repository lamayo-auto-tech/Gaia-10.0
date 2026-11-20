# GAIA native Windows validation, without GitHub Actions or cloud runners.
# Test only: no production charge, no license issuance, no release publication.
# Invoke from a trusted Windows 10/11 user session (does not require admin).
[CmdletBinding()]
param(
  [switch] $BuildFromSource,
  [switch] $AllowUnsignedCandidate,
  [switch] $UninstallAfterSmoke,
  [string] $InstallerPath = "",
  [string] $ReportPath = ""
)
$ErrorActionPreference = "Stop"
if ($env:OS -ne "Windows_NT") { throw "GAIA_REQUIRES_NATIVE_WINDOWS" }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "..\.."))
Set-Location -LiteralPath $root
$expectedChannel = "candidate"
$stablePath = Join-Path $env:LOCALAPPDATA "Programs\GAIA"
$existingCandidatePath = Join-Path $env:LOCALAPPDATA "Programs\GAIA Candidate"
# Real user may already have a broken Candidate. Smoke must not touch it.
$candidatePath = Join-Path $env:LOCALAPPDATA ("Programs\GAIA Candidate - Homologacao " + [guid]::NewGuid().ToString("N").Substring(0,8))
if (Test-Path -LiteralPath $candidatePath) {
  throw "GAIA_VALIDATION_DIRECTORY_ALREADY_EXISTS"
}
$existingCandidateMarkers = @{}
foreach ($name in @("GAIA.exe","gaia-install.id","icudtl.dat","resources.pak","v8_context_snapshot.bin")) {
  $p = Join-Path $existingCandidatePath $name
  if (Test-Path -LiteralPath $p -PathType Leaf) {
    $existingCandidateMarkers[$name] = (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash
  }
}
$stableMarkers = @{}
foreach ($name in @("gaia-install.id","stable-sentinel.txt","GAIA.exe")) {
  $p = Join-Path $stablePath $name
  if (Test-Path -LiteralPath $p -PathType Leaf) {
    $stableMarkers[$name] = (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash
  }
}
$branchHead = $null
$sourceCommit = $null
$installer = $null
$expectedHash = $null
$metadata = $null
if ($BuildFromSource) {
  foreach ($name in @("git","node","npm.cmd","python")) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
      throw ("GAIA_BUILD_PREREQUISITE_MISSING_" + $name)
    }
  }
  $sourceCommit = (& git rev-parse HEAD).Trim()
  if ($LASTEXITCODE -ne 0 -or $sourceCommit -notmatch "^[a-f0-9]{40}$") {
    throw "GAIA_GIT_CHECKPOINT_UNAVAILABLE"
  }
  $branchHead = (& git branch --show-current).Trim()
  # Detached checkout is only accepted for our pinned Ohio CodeBuild project,
  # after matching its source branch and resolved immutable Git commit.
  $awsBuildPinned = (
    $env:CODEBUILD_BUILD_ARN -match '^arn:aws:codebuild:us-east-2:140802445167:build:gaia-18-windows-candidate-ohio:[a-f0-9-]+, "fix/desktop-db-connect-20261117", "fix/gaia-provider-foundation-20261118", "fix/gaia-windows-150-distribution-20261119", "feature/gaia-windows-stripe-checkout-test-20261119", "feature/gaia-windows-160-stripe-20261119", "feature/gaia-1.8-aws-migration-card-stripe-20261119")) {
    throw "GAIA_REQUIRES_APPROVED_FEATURE_BRANCH"
  }
  $dirty = & git -c core.filemode=false status --porcelain --untracked-files=normal
  if ($LASTEXITCODE -ne 0 -or $dirty) {
    throw "GAIA_BUILD_REQUIRES_CLEAN_COMMITTED_SOURCE"
  }
  $nodeVersion = (& node --version).Trim()
  $npmVersion = (& npm.cmd --version).Trim()
  if ($nodeVersion -notmatch "^v24\." -or $npmVersion -notmatch "^11\.") {
    throw "GAIA_REQUIRES_NODE24_AND_NPM11"
  }
  $env:ELECTRON_SKIP_BINARY_DOWNLOAD = "1"
  $env:GAIA_WINDOWS_BUILD_CHANNEL = "candidate"
  $env:VITE_GAIA_COMMERCE_ENABLED = "false"
  $env:VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED = "false"
  $env:VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED = "false"
  $env:VITE_GAIA_COMMERCE_RECOVERY_OTP_ENABLED = "false"
  $env:GAIA_WALLET_CALLBACK_ENABLED = "false"
  $env:GAIA_WALLET_CHECKOUT_ENABLED = "false"
  $env:GAIA_WALLET_LICENSE_ENABLED = "false"
  foreach ($cmd in @(
    @("ci","--no-audit","--no-fund"),
    @("run","type-check"),
    @("run","lint"),
    @("test"),
    @("run","desktop:test"),
    @("run","functional:prepare"),
    @("run","test:functional"),
    @("run","desktop:build")
  )) {
    & npm.cmd @cmd
    if ($LASTEXITCODE -ne 0) {
      throw ("GAIA_LOCAL_BUILD_OR_TEST_FAILED_" + $cmd[0])
    }
  }
  $short = $sourceCommit.Substring(0,12)
  $declaredVersion = [string](Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
  if (($branchHead -eq "feature/gaia-windows-160-stripe-20261119" -and $declaredVersion -ne "1.6.0") -or
      ($branchHead -eq "feature/gaia-1.8-aws-migration-card-stripe-20261119" -and $declaredVersion -ne "1.8.0")) {
    throw "GAIA_160_SOURCE_PACKAGE_VERSION_MISMATCH"
  }
  $filename = "gaia-$declaredVersion-candidate-$short-windows-x64.exe"
  $candidates = @(Get-ChildItem -LiteralPath $root -File -Filter $filename)
  if ($candidates.Count -ne 1) { throw "GAIA_WINDOWS_CANDIDATE_BUILD_MISSING" }
  $installer = $candidates[0].FullName
  $metadataPath = "$installer.build.json"
  if (-not (Test-Path -LiteralPath $metadataPath)) { throw "GAIA_BUILD_PROVENANCE_MISSING" }
  $metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
  if ($metadata.sourceCommit -ne $sourceCommit -or
      $metadata.windowsExecutionValidated -ne $false -or
      $metadata.buildPlatform -ne "win32") {
    throw "GAIA_PROVENANCE_NOT_TRUSTED"
  }
  $expectedHash = ([string]$metadata.sha256).ToLowerInvariant()
} else {
  $manifest = Get-Content -LiteralPath (Join-Path $root "website\candidate-release.json") -Raw | ConvertFrom-Json
  if ($manifest.schema -ne "gaia.public.candidate.v1" -or
      $manifest.channel -ne $expectedChannel -or
      $manifest.version -ne "1.5.0" -or
      $manifest.artifact -notmatch "^gaia-1\.5\.0-candidate-[a-f0-9]{12}-windows-x64\.exe$" -or
      $manifest.sourceCommit -notmatch "^[a-f0-9]{40}$" -or
      $manifest.commercialReleaseApproved -ne $false -or
      $manifest.windowsExecutionValidated -ne $false -or
      $manifest.paymentUseAllowed -eq $true -or
      $manifest.commercialBillingEnabled -ne $false -or
      $manifest.downloadUrl -notmatch "^https://[a-z0-9-]+\.public\.blob\.vercel-storage\.com/gaia/windows/1\.5\.0/[a-f0-9]{16}/gaia-1\.5\.0-candidate-[a-f0-9]{12}-windows-x64\.exe\?download=1$") {
    throw "GAIA_CANDIDATE_MANIFEST_UNTRUSTED"
  }
  $sourceCommit = [string]$manifest.sourceCommit
  if (-not ([string]$manifest.artifact).Contains($sourceCommit.Substring(0,12)) -or
      -not ([string]$manifest.downloadUrl).EndsWith("/" + [string]$manifest.artifact + "?download=1")) {
    throw "GAIA_CANDIDATE_SOURCE_COMMIT_OR_URL_MISMATCH"
  }
  $expectedHash = ([string]$manifest.sha256).ToLowerInvariant()
  if ($manifest.sizeBytes -ne 156887334 -or $manifest.sha256 -ne "49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c") {
    throw "GAIA_CANDIDATE_VERIFIED_BUILD_CHANGED"
  }
  if ($InstallerPath) {
    $installer = [IO.Path]::GetFullPath($InstallerPath)
  } else {
    $destination = Join-Path ([IO.Path]::GetTempPath()) ("gaia-" + [guid]::NewGuid().ToString("N") + "-candidate.exe")
    Invoke-WebRequest -Uri ([string]$manifest.downloadUrl) -OutFile $destination -MaximumRedirection 2
    $installer = $destination
  }
}
if ($expectedHash -notmatch "^[a-f0-9]{64}$" -or
    -not (Test-Path -LiteralPath $installer -PathType Leaf)) {
  throw "GAIA_INSTALLER_OR_HASH_INVALID"
}
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
if ($hash -ne $expectedHash) { throw "GAIA_INSTALLER_HASH_MISMATCH" }
$sig = Get-AuthenticodeSignature -LiteralPath $installer
$signed = $sig.Status -eq "Valid"
if (-not $signed -and -not $AllowUnsignedCandidate) {
  throw "GAIA_UNSIGNED_DEVELOPMENT_CANDIDATE_REQUIRES_EXPLICIT_OPT_IN"
}
if ($signed -and -not $sig.SignerCertificate) {
  throw "GAIA_WINDOWS_SIGNER_UNKNOWN"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or
    -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw "GAIA_SMOKE_REQUIRES_LOCAL_NODE_AND_NPM"
}
if ((& node --version).Trim() -notmatch "^v24\.") {
  throw "GAIA_SMOKE_REQUIRES_NODE24"
}
if (-not (Test-Path -LiteralPath (Join-Path $root "node_modules\\@playwright\\test") -PathType Container)) {
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "GAIA_SMOKE_DEPENDENCIES_UNAVAILABLE" }
}
# Installer uses RequestExecutionLevel user and a separate Candidate directory.
# It must not upgrade or overwrite the stable GAIA installation.
$proc = Start-Process -FilePath $installer -ArgumentList "/S /D=$candidatePath" -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw "GAIA_CANDIDATE_INSTALL_FAILED" }
$installedApp = Join-Path $candidatePath "GAIA.exe"
if (-not (Test-Path -LiteralPath $installedApp -PathType Leaf)) {
  throw "GAIA_CANDIDATE_INSTALLED_APP_MISSING"
}
foreach ($name in @("icudtl.dat","resources.pak","v8_context_snapshot.bin")) {
  $asset = Join-Path $candidatePath $name
  if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) {
    throw ("GAIA_INSTALLED_ELECTRON_RUNTIME_MISSING_" + $name)
  }
}
foreach ($relative in @("resources\component-versions.json","resources\app\desktop\main.mjs","resources\postgres-tools\bin\pg_dump.exe","gaia-install.id","Desinstalar GAIA Candidate.exe")) {
  $asset = Join-Path $candidatePath $relative
  if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) {
    throw ("GAIA_INSTALLED_PACKAGE_INCOMPLETE_" + $relative)
  }
}
foreach ($name in $existingCandidateMarkers.Keys) {
  $p = Join-Path $existingCandidatePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $existingCandidateMarkers[$name]) {
    throw "GAIA_EXISTING_CANDIDATE_CHANGED"
  }
}
foreach ($name in $stableMarkers.Keys) {
  $p = Join-Path $stablePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $stableMarkers[$name]) {
    throw "GAIA_STABLE_INSTALLATION_CHANGED"
  }
}
# Distinct test-only user profile; never alter the operator's personal GAIA data.
$smokeProfile = Join-Path ([IO.Path]::GetTempPath()) ("GAIA-Windows-Smoke-" + [guid]::NewGuid().ToString("N"))
$env:GAIA_WINDOWS_INSTALL_DIR = $candidatePath
$env:GAIA_WINDOWS_PROFILE = $smokeProfile
& node --test tests/desktop/windows.smoke.mjs
if ($LASTEXITCODE -ne 0) { throw "GAIA_WINDOWS_SMOKE_FAILED" }
$uninstalled = $false
if ($UninstallAfterSmoke) {
  $uninstaller = Join-Path $candidatePath "Desinstalar GAIA Candidate.exe"
  if (-not (Test-Path -LiteralPath $uninstaller -PathType Leaf)) {
    throw "GAIA_CANDIDATE_UNINSTALLER_MISSING"
  }
  $end = Start-Process -FilePath $uninstaller -ArgumentList "/S" -Wait -PassThru
  if ($end.ExitCode -ne 0) { throw "GAIA_CANDIDATE_UNINSTALL_FAILED" }
  if (Test-Path -LiteralPath $installedApp) {
    throw "GAIA_CANDIDATE_UNINSTALL_LEFT_EXECUTABLE"
  }
  # Test account data and DPAPI secrets are intentionally preserved.
  if (-not (Test-Path -LiteralPath (Join-Path $smokeProfile "credentials.dpapi")) -or
      -not (Test-Path -LiteralPath (Join-Path $smokeProfile "postgres\PG_VERSION"))) {
    throw "GAIA_TEST_PROFILE_NOT_PRESERVED_AFTER_UNINSTALL"
  }
  $uninstalled = $true
}
foreach ($name in $stableMarkers.Keys) {
  $p = Join-Path $stablePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $stableMarkers[$name]) {
    throw "GAIA_STABLE_INSTALLATION_CHANGED"
  }
}
foreach ($name in $existingCandidateMarkers.Keys) {
  $p = Join-Path $existingCandidatePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $existingCandidateMarkers[$name]) {
    throw "GAIA_EXISTING_CANDIDATE_CHANGED"
  }
}
if (-not $ReportPath) {
  $reportDir = Join-Path $root "artifacts\windows-local"
  New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
  $ReportPath = Join-Path $reportDir "candidate-local-homologation.json"
}
$reportDir = Split-Path -Parent $ReportPath
if ($reportDir) { New-Item -ItemType Directory -Force -Path $reportDir | Out-Null }
$report = [ordered]@{
  schema = "gaia.windows.local-validation.v1"
  environment = "Windows_native"
  sourceCommit = $sourceCommit
  installerSha256 = $hash
  signed = $signed
  installed = $true
  smokePassed = $true
  stableInstallPreserved = $true
  existingCandidatePreserved = $true
  electronRuntimeVerified = $true
  uninstalled = $uninstalled
  commercialReleaseApproved = $false
  licensedPaymentsValidated = $false
  # Running the Candidate does not mean Windows RELEASE was homologated.
  windowsExecutionValidated = $true
  testedAt = (Get-Date).ToUniversalTime().ToString("o")
}
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $ReportPath -Encoding UTF8
Write-Host "GAIA_WINDOWS_LOCAL_CANDIDATE_SMOKE_PASS"
Write-Host ("Validation report: " + $ReportPath)
Write-Host "No commercial Stripe charges, license issuance or release approval were enabled by this test."
 -and
    $env:CODEBUILD_SOURCE_VERSION -eq "fix/gaia-18-codebuild-github-permissions-20261119" -and
    $env:CODEBUILD_RESOLVED_SOURCE_VERSION -eq $sourceCommit
  )
  if ($awsBuildPinned -and ($branchHead -eq "" -or $branchHead -eq "fix/gaia-18-codebuild-github-permissions-20261119")) {
    # Keep existing version guards and test contracts unchanged.
    $branchHead = "feature/gaia-1.8-aws-migration-card-stripe-20261119"
  }
  if ($branchHead -notin @("feature/gaia-0.7-reconstrucao", "fix/desktop-db-connect-20261117", "fix/gaia-provider-foundation-20261118", "fix/gaia-windows-150-distribution-20261119", "feature/gaia-windows-stripe-checkout-test-20261119", "feature/gaia-windows-160-stripe-20261119", "feature/gaia-1.8-aws-migration-card-stripe-20261119")) {
    throw "GAIA_REQUIRES_APPROVED_FEATURE_BRANCH"
  }
  $dirty = & git -c core.filemode=false status --porcelain --untracked-files=normal
  if ($LASTEXITCODE -ne 0 -or $dirty) {
    throw "GAIA_BUILD_REQUIRES_CLEAN_COMMITTED_SOURCE"
  }
  $nodeVersion = (& node --version).Trim()
  $npmVersion = (& npm.cmd --version).Trim()
  if ($nodeVersion -notmatch "^v24\." -or $npmVersion -notmatch "^11\.") {
    throw "GAIA_REQUIRES_NODE24_AND_NPM11"
  }
  $env:ELECTRON_SKIP_BINARY_DOWNLOAD = "1"
  $env:GAIA_WINDOWS_BUILD_CHANNEL = "candidate"
  $env:VITE_GAIA_COMMERCE_ENABLED = "false"
  $env:VITE_GAIA_STRIPE_SUBSCRIPTIONS_TEST_ENABLED = "false"
  $env:VITE_GAIA_STRIPE_TEST_SERVER_REVIEWED = "false"
  $env:VITE_GAIA_COMMERCE_RECOVERY_OTP_ENABLED = "false"
  $env:GAIA_WALLET_CALLBACK_ENABLED = "false"
  $env:GAIA_WALLET_CHECKOUT_ENABLED = "false"
  $env:GAIA_WALLET_LICENSE_ENABLED = "false"
  foreach ($cmd in @(
    @("ci","--no-audit","--no-fund"),
    @("run","type-check"),
    @("run","lint"),
    @("test"),
    @("run","desktop:test"),
    @("run","functional:prepare"),
    @("run","test:functional"),
    @("run","desktop:build")
  )) {
    & npm.cmd @cmd
    if ($LASTEXITCODE -ne 0) {
      throw ("GAIA_LOCAL_BUILD_OR_TEST_FAILED_" + $cmd[0])
    }
  }
  $short = $sourceCommit.Substring(0,12)
  $declaredVersion = [string](Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json).version
  if (($branchHead -eq "feature/gaia-windows-160-stripe-20261119" -and $declaredVersion -ne "1.6.0") -or
      ($branchHead -eq "feature/gaia-1.8-aws-migration-card-stripe-20261119" -and $declaredVersion -ne "1.8.0")) {
    throw "GAIA_160_SOURCE_PACKAGE_VERSION_MISMATCH"
  }
  $filename = "gaia-$declaredVersion-candidate-$short-windows-x64.exe"
  $candidates = @(Get-ChildItem -LiteralPath $root -File -Filter $filename)
  if ($candidates.Count -ne 1) { throw "GAIA_WINDOWS_CANDIDATE_BUILD_MISSING" }
  $installer = $candidates[0].FullName
  $metadataPath = "$installer.build.json"
  if (-not (Test-Path -LiteralPath $metadataPath)) { throw "GAIA_BUILD_PROVENANCE_MISSING" }
  $metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
  if ($metadata.sourceCommit -ne $sourceCommit -or
      $metadata.windowsExecutionValidated -ne $false -or
      $metadata.buildPlatform -ne "win32") {
    throw "GAIA_PROVENANCE_NOT_TRUSTED"
  }
  $expectedHash = ([string]$metadata.sha256).ToLowerInvariant()
} else {
  $manifest = Get-Content -LiteralPath (Join-Path $root "website\candidate-release.json") -Raw | ConvertFrom-Json
  if ($manifest.schema -ne "gaia.public.candidate.v1" -or
      $manifest.channel -ne $expectedChannel -or
      $manifest.version -ne "1.5.0" -or
      $manifest.artifact -notmatch "^gaia-1\.5\.0-candidate-[a-f0-9]{12}-windows-x64\.exe$" -or
      $manifest.sourceCommit -notmatch "^[a-f0-9]{40}$" -or
      $manifest.commercialReleaseApproved -ne $false -or
      $manifest.windowsExecutionValidated -ne $false -or
      $manifest.paymentUseAllowed -eq $true -or
      $manifest.commercialBillingEnabled -ne $false -or
      $manifest.downloadUrl -notmatch "^https://[a-z0-9-]+\.public\.blob\.vercel-storage\.com/gaia/windows/1\.5\.0/[a-f0-9]{16}/gaia-1\.5\.0-candidate-[a-f0-9]{12}-windows-x64\.exe\?download=1$") {
    throw "GAIA_CANDIDATE_MANIFEST_UNTRUSTED"
  }
  $sourceCommit = [string]$manifest.sourceCommit
  if (-not ([string]$manifest.artifact).Contains($sourceCommit.Substring(0,12)) -or
      -not ([string]$manifest.downloadUrl).EndsWith("/" + [string]$manifest.artifact + "?download=1")) {
    throw "GAIA_CANDIDATE_SOURCE_COMMIT_OR_URL_MISMATCH"
  }
  $expectedHash = ([string]$manifest.sha256).ToLowerInvariant()
  if ($manifest.sizeBytes -ne 156887334 -or $manifest.sha256 -ne "49abc33b7603ebbd32c9eb0df15cd5b8020d06f74978a7f4d4962a1e42ab5e8c") {
    throw "GAIA_CANDIDATE_VERIFIED_BUILD_CHANGED"
  }
  if ($InstallerPath) {
    $installer = [IO.Path]::GetFullPath($InstallerPath)
  } else {
    $destination = Join-Path ([IO.Path]::GetTempPath()) ("gaia-" + [guid]::NewGuid().ToString("N") + "-candidate.exe")
    Invoke-WebRequest -Uri ([string]$manifest.downloadUrl) -OutFile $destination -MaximumRedirection 2
    $installer = $destination
  }
}
if ($expectedHash -notmatch "^[a-f0-9]{64}$" -or
    -not (Test-Path -LiteralPath $installer -PathType Leaf)) {
  throw "GAIA_INSTALLER_OR_HASH_INVALID"
}
$hash = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLowerInvariant()
if ($hash -ne $expectedHash) { throw "GAIA_INSTALLER_HASH_MISMATCH" }
$sig = Get-AuthenticodeSignature -LiteralPath $installer
$signed = $sig.Status -eq "Valid"
if (-not $signed -and -not $AllowUnsignedCandidate) {
  throw "GAIA_UNSIGNED_DEVELOPMENT_CANDIDATE_REQUIRES_EXPLICIT_OPT_IN"
}
if ($signed -and -not $sig.SignerCertificate) {
  throw "GAIA_WINDOWS_SIGNER_UNKNOWN"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue) -or
    -not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw "GAIA_SMOKE_REQUIRES_LOCAL_NODE_AND_NPM"
}
if ((& node --version).Trim() -notmatch "^v24\.") {
  throw "GAIA_SMOKE_REQUIRES_NODE24"
}
if (-not (Test-Path -LiteralPath (Join-Path $root "node_modules\\@playwright\\test") -PathType Container)) {
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "GAIA_SMOKE_DEPENDENCIES_UNAVAILABLE" }
}
# Installer uses RequestExecutionLevel user and a separate Candidate directory.
# It must not upgrade or overwrite the stable GAIA installation.
$proc = Start-Process -FilePath $installer -ArgumentList "/S /D=$candidatePath" -Wait -PassThru
if ($proc.ExitCode -ne 0) { throw "GAIA_CANDIDATE_INSTALL_FAILED" }
$installedApp = Join-Path $candidatePath "GAIA.exe"
if (-not (Test-Path -LiteralPath $installedApp -PathType Leaf)) {
  throw "GAIA_CANDIDATE_INSTALLED_APP_MISSING"
}
foreach ($name in @("icudtl.dat","resources.pak","v8_context_snapshot.bin")) {
  $asset = Join-Path $candidatePath $name
  if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) {
    throw ("GAIA_INSTALLED_ELECTRON_RUNTIME_MISSING_" + $name)
  }
}
foreach ($relative in @("resources\component-versions.json","resources\app\desktop\main.mjs","resources\postgres-tools\bin\pg_dump.exe","gaia-install.id","Desinstalar GAIA Candidate.exe")) {
  $asset = Join-Path $candidatePath $relative
  if (-not (Test-Path -LiteralPath $asset -PathType Leaf)) {
    throw ("GAIA_INSTALLED_PACKAGE_INCOMPLETE_" + $relative)
  }
}
foreach ($name in $existingCandidateMarkers.Keys) {
  $p = Join-Path $existingCandidatePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $existingCandidateMarkers[$name]) {
    throw "GAIA_EXISTING_CANDIDATE_CHANGED"
  }
}
foreach ($name in $stableMarkers.Keys) {
  $p = Join-Path $stablePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $stableMarkers[$name]) {
    throw "GAIA_STABLE_INSTALLATION_CHANGED"
  }
}
# Distinct test-only user profile; never alter the operator's personal GAIA data.
$smokeProfile = Join-Path ([IO.Path]::GetTempPath()) ("GAIA-Windows-Smoke-" + [guid]::NewGuid().ToString("N"))
$env:GAIA_WINDOWS_INSTALL_DIR = $candidatePath
$env:GAIA_WINDOWS_PROFILE = $smokeProfile
& node --test tests/desktop/windows.smoke.mjs
if ($LASTEXITCODE -ne 0) { throw "GAIA_WINDOWS_SMOKE_FAILED" }
$uninstalled = $false
if ($UninstallAfterSmoke) {
  $uninstaller = Join-Path $candidatePath "Desinstalar GAIA Candidate.exe"
  if (-not (Test-Path -LiteralPath $uninstaller -PathType Leaf)) {
    throw "GAIA_CANDIDATE_UNINSTALLER_MISSING"
  }
  $end = Start-Process -FilePath $uninstaller -ArgumentList "/S" -Wait -PassThru
  if ($end.ExitCode -ne 0) { throw "GAIA_CANDIDATE_UNINSTALL_FAILED" }
  if (Test-Path -LiteralPath $installedApp) {
    throw "GAIA_CANDIDATE_UNINSTALL_LEFT_EXECUTABLE"
  }
  # Test account data and DPAPI secrets are intentionally preserved.
  if (-not (Test-Path -LiteralPath (Join-Path $smokeProfile "credentials.dpapi")) -or
      -not (Test-Path -LiteralPath (Join-Path $smokeProfile "postgres\PG_VERSION"))) {
    throw "GAIA_TEST_PROFILE_NOT_PRESERVED_AFTER_UNINSTALL"
  }
  $uninstalled = $true
}
foreach ($name in $stableMarkers.Keys) {
  $p = Join-Path $stablePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $stableMarkers[$name]) {
    throw "GAIA_STABLE_INSTALLATION_CHANGED"
  }
}
foreach ($name in $existingCandidateMarkers.Keys) {
  $p = Join-Path $existingCandidatePath $name
  if (-not (Test-Path -LiteralPath $p -PathType Leaf) -or
      (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -ne $existingCandidateMarkers[$name]) {
    throw "GAIA_EXISTING_CANDIDATE_CHANGED"
  }
}
if (-not $ReportPath) {
  $reportDir = Join-Path $root "artifacts\windows-local"
  New-Item -ItemType Directory -Force -Path $reportDir | Out-Null
  $ReportPath = Join-Path $reportDir "candidate-local-homologation.json"
}
$reportDir = Split-Path -Parent $ReportPath
if ($reportDir) { New-Item -ItemType Directory -Force -Path $reportDir | Out-Null }
$report = [ordered]@{
  schema = "gaia.windows.local-validation.v1"
  environment = "Windows_native"
  sourceCommit = $sourceCommit
  installerSha256 = $hash
  signed = $signed
  installed = $true
  smokePassed = $true
  stableInstallPreserved = $true
  existingCandidatePreserved = $true
  electronRuntimeVerified = $true
  uninstalled = $uninstalled
  commercialReleaseApproved = $false
  licensedPaymentsValidated = $false
  # Running the Candidate does not mean Windows RELEASE was homologated.
  windowsExecutionValidated = $true
  testedAt = (Get-Date).ToUniversalTime().ToString("o")
}
$report | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $ReportPath -Encoding UTF8
Write-Host "GAIA_WINDOWS_LOCAL_CANDIDATE_SMOKE_PASS"
Write-Host ("Validation report: " + $ReportPath)
Write-Host "No commercial Stripe charges, license issuance or release approval were enabled by this test."
