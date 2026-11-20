# GAIA 1.8: fail-closed provenance for local Windows and AWS CodeBuild.
# Source is allowed only from reviewed branches or attested, immutable AWS input.
function Assert-Gaia180Source {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory=$true)][string]$Commit,
    [AllowEmptyString()][string]$Branch = "",
    [switch]$AllowHistoricalLocalBranches
  )
  if ($Commit -notmatch '^[a-f0-9]{40}$') {
    throw "GAIA_180_INVALID_SOURCE_COMMIT"
  }
  $featureBranch = "feature/gaia-1.8-aws-migration-card-stripe-20261119"
  $awsBranch = "fix/gaia-18-codebuild-github-permissions-20261119"
  if ($env:CODEBUILD_BUILD_ARN) {
    # Actual CodeBuild build ARN has "build/<project>:<uuid>", not "build:<project>".
    if ($env:CODEBUILD_BUILD_ARN -notmatch '^arn:aws:codebuild:us-east-2:140802445167:build/gaia-18-windows-candidate-ohio:[a-f0-9-]+$') {
      throw "GAIA_180_UNAPPROVED_AWS_BUILD_PROJECT"
    }
    $approvedGit = (
      $env:CODEBUILD_SOURCE_REPO_URL -eq "https://github.com/keday49c/Gaia-10.0.git" -and
      $env:CODEBUILD_SOURCE_VERSION -eq $awsBranch -and
      $env:CODEBUILD_RESOLVED_SOURCE_VERSION -eq $Commit
    )
    $s3Source = [string]$env:CODEBUILD_SOURCE_REPO_URL
    $s3Pattern = '^s3://gaia-18-ohio-candidate-artifacts-140802445167/windows-candidates/source-zip/gaia-1\.8\.0-([a-f0-9]{40})\.zip$'
    $match = [regex]::Match($s3Source, $s3Pattern)
    $approvedS3 = ($match.Success -and $match.Groups[1].Value -eq $Commit)
    if (-not ($approvedGit -or $approvedS3)) {
      throw "GAIA_180_AWS_SOURCE_NOT_ATTESTED"
    }
    # S3 ZIP contains Git metadata, and the Git HEAD has already been read from it.
    # The filename must match the exact Git SHA; no unsigned client-side flag suffices.
    Write-Host ("GAIA_180_AWS_SOURCE_VERIFIED " + $Commit)
    return
  }
  $allowedLocal = @($featureBranch, $awsBranch)
  if ($AllowHistoricalLocalBranches) {
    $allowedLocal += @(
      "feature/gaia-0.7-reconstrucao",
      "fix/desktop-db-connect-20261117",
      "fix/gaia-provider-foundation-20261118",
      "fix/gaia-windows-150-distribution-20261119",
      "feature/gaia-windows-stripe-checkout-test-20261119",
      "feature/gaia-windows-160-stripe-20261119"
    )
  }
  if ($Branch -notin $allowedLocal) {
    throw "GAIA_180_UNAPPROVED_LOCAL_SOURCE_BRANCH"
  }
}
