# Packs the curated wallpaper folders into the numbered bundles the app installs
# on first run or after a bundle version bump.
#
#   powershell -ExecutionPolicy Bypass -File .\tools\pack-wallpapers.ps1
#   powershell -ExecutionPolicy Bypass -File .\tools\pack-wallpapers.ps1 -Verify
#
# Bundle numbering must stay stable: installed copies only extract zips with an
# index greater than the saved WallpaperBundleVersion, so never renumber or
# repack an existing bundle with different content.

param(
    [switch]$Verify
)

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$contentDir = Join-Path $repo 'wallpapers'
$bundleDir = Join-Path $repo 'src\Lively\Lively\Bundle\wallpapers'
$manifestPath = Join-Path $contentDir 'bundles.json'

if (-not (Test-Path $manifestPath)) {
    throw "Missing bundle manifest: $manifestPath"
}

$manifest = Get-Content -Raw -LiteralPath $manifestPath | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null

$failures = 0
foreach ($entry in $manifest.PSObject.Properties) {
    $number = $entry.Name
    $folders = @($entry.Value)
    $zipPath = Join-Path $bundleDir "$number.zip"

    $sources = @()
    foreach ($folder in $folders) {
        $source = Join-Path $contentDir $folder
        if (-not (Test-Path (Join-Path $source 'LivelyInfo.json'))) {
            Write-Warning "Skipping '$folder': no LivelyInfo.json in $source"
            $failures++
            continue
        }
        $sources += $source
    }

    if ($sources.Count -eq 0) { continue }

    if ($Verify) {
        if (-not (Test-Path $zipPath)) {
            Write-Warning "Bundle $number.zip is missing (expected $($sources.Count) wallpaper(s))."
            $failures++
            continue
        }
        Write-Host "$number.zip present ($([math]::Round((Get-Item $zipPath).Length / 1KB)) KB, $($sources.Count) wallpaper(s))"
        continue
    }

    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    Compress-Archive -Path $sources -DestinationPath $zipPath -CompressionLevel Optimal
    Write-Host "$number.zip -> $([math]::Round((Get-Item $zipPath).Length / 1KB)) KB ($($sources.Count) wallpaper(s))"
}

if ($Verify -and $failures -eq 0) {
    Write-Host 'All bundles match the manifest.'
}

if ($failures -gt 0) {
    throw "$failures bundle problem(s) found."
}
