# GAIA Windows commercial-signature gate.
# Run on a REAL, trusted Windows machine only after signing the installer and
# installed GAIA.exe with a trusted publisher certificate. Never signs files or
# publishes releases; writes evidence for a separate human-controlled approval.
param(
    [Parameter(Mandatory=$true)][string] $InstallerPath,
    [Parameter(Mandatory=$true)][string] $InstalledAppPath,
    [Parameter(Mandatory=$true)][string] $ExpectedSha256,
    [Parameter(Mandatory=$true)][string] $ExpectedSignerThumbprint,
    [Parameter(Mandatory=$true)][string] $ReportPath
)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT') { throw 'GAIA_WINDOWS_HOST_REQUIRED' }
if ($ExpectedSha256 -notmatch '^[a-fA-F0-9]{64}$') { throw 'GAIA_RELEASE_HASH_INVALID' }
if ($ExpectedSignerThumbprint -notmatch '^[a-fA-F0-9]{40}$') { throw 'GAIA_SIGNER_THUMBPRINT_INVALID' }
if (-not (Test-Path -LiteralPath $InstallerPath -PathType Leaf)) { throw 'GAIA_INSTALLER_MISSING' }
if (-not (Test-Path -LiteralPath $InstalledAppPath -PathType Leaf)) { throw 'GAIA_INSTALLED_APPLICATION_MISSING' }
$actual = (Get-FileHash -LiteralPath $InstallerPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $ExpectedSha256.ToLowerInvariant()) { throw 'GAIA_RELEASE_HASH_MISMATCH' }
$thumbprint = $ExpectedSignerThumbprint.ToUpperInvariant()
$files = @($InstallerPath, $InstalledAppPath)
foreach ($file in $files) {
    $sign = Get-AuthenticodeSignature -LiteralPath $file
    if ($sign.Status -ne 'Valid') { throw 'GAIA_AUTHENTICODE_INVALID' }
    if (-not $sign.SignerCertificate -or $sign.SignerCertificate.Thumbprint.ToUpperInvariant() -ne $thumbprint) {
        throw 'GAIA_UNEXPECTED_SIGNER'
    }
    if (-not $sign.TimeStamperCertificate) { throw 'GAIA_SIGNATURE_TIMESTAMP_MISSING' }
}
try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    if (-not $mp.AntivirusEnabled -or -not $mp.RealTimeProtectionEnabled) {
        throw 'GAIA_DEFENDER_NOT_ENABLED'
    }
    foreach ($file in $files) {
        Start-MpScan -ScanType CustomScan -ScanPath $file -ErrorAction Stop
        $full = [IO.Path]::GetFullPath($file)
        $threats = @(Get-MpThreatDetection -ErrorAction Stop | Where-Object {
            @($_.Resources | Where-Object {
                $_.IndexOf($full,[StringComparison]::OrdinalIgnoreCase) -ge 0
            }).Count -gt 0
        })
        if ($threats.Count -gt 0) { throw 'GAIA_DEFENDER_DETECTION_REQUIRES_REVIEW' }
    }
} catch {
    # Defender unavailable is NOT a pass; never suppress antivirus errors.
    throw 'GAIA_DEFENDER_VERIFICATION_FAILED'
}
$result = [ordered]@{
    schema = 'gaia.windows.signing.v1'
    installerSha256 = $actual
    installerSignatureValid = $true
    installedAppSignatureValid = $true
    timestamped = $true
    defenderScan = 'completed-with-no-recorded-detection'
    testedOnWindows = $true
    # This gate checks signatures and scanner only. Installation smoke,
    # payments, license issuance and user acceptance require separate proof.
    windowsExecutionValidated = $false
    commercialReleaseApproved = $false
    checkedAt = (Get-Date).ToUniversalTime().ToString('o')
}
$parent = Split-Path -Parent $ReportPath
if ($parent) { New-Item -ItemType Directory -Path $parent -Force | Out-Null }
$result | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $ReportPath -Encoding UTF8
Write-Host 'GAIA_COMMERCIAL_SIGNING_GATE_PASS (not a release approval)'
