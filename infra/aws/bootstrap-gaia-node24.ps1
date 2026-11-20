# GAIA AWS CodeBuild Windows 2022: install portable official Node 24.x,
# verifying the published SHA256 manifest before executing the archive.
$ErrorActionPreference="Stop"
$releases=Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json" -TimeoutSec 35
$selected=$releases | Where-Object { $_.version -match '^v24\.\d+\.\d+$' } |
  Sort-Object -Property @{Expression={[version]$_.version.Substring(1)}} -Descending |
  Select-Object -First 1
if (-not $selected) { throw "GAIA_NODE24_RELEASE_NOT_FOUND" }
$version=[string]$selected.version
$archive="node-$version-win-x64.zip"
$base="https://nodejs.org/dist/$version/"
$shaFile=(Invoke-WebRequest -Uri ($base+"SHASUMS256.txt") -TimeoutSec 35 -UseBasicParsing).Content
$line=($shaFile -split "`n" | Where-Object { $_ -match ("^[a-f0-9]{64}\s+"+[regex]::Escape($archive)+"\s*$") } | Select-Object -First 1)
if (-not $line) { throw "GAIA_NODE24_OFFICIAL_HASH_MISSING" }
$expected=($line -split "\s+")[0].ToLowerInvariant()
$dir=Join-Path $env:TEMP ("gaia-node-"+[guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$zip=Join-Path $dir $archive
Invoke-WebRequest -Uri ($base+$archive) -OutFile $zip -TimeoutSec 120 -UseBasicParsing
$got=(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
if ($got -ne $expected) { throw "GAIA_NODE24_SHA256_MISMATCH" }
Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
$nodeHome=Join-Path $dir ("node-"+$version+"-win-x64")
if (-not (Test-Path -LiteralPath (Join-Path $nodeHome "node.exe"))) {
  throw "GAIA_NODE24_ZIP_INCOMPLETE"
}
$env:PATH=$nodeHome+";"+$env:PATH
$nv=(& node --version).Trim()
$pm=(& npm.cmd --version).Trim()
if ($nv -notmatch '^v24\.' -or $pm -notmatch '^11\.') {
  throw "GAIA_NODE24_NPM11_TOOLCHAIN_REQUIRED"
}
Write-Host ("GAIA_NODE24_VERIFIED "+$nv+" npm "+$pm)
