<#
.SYNOPSIS
  Builds Wicked Essentials pack 3 (Bundle/wallpapers/3.zip) from wallpapers-src/.

.DESCRIPTION
  Wallpaper sources are text (HTML/JS/JSON) plus preview.png.b64, so the
  whole pack can live in Git as text. This script decodes the previews and
  zips each wallpaper folder into src/Lively/Lively/Bundle/wallpapers/3.zip
  with backslash entry names, matching bundles 1.zip and 2.zip.

  It runs automatically before build (see Lively.csproj) and can also be
  run by hand. With -OutDir it also copies the zip into the build output,
  because the Bundle\** content glob is evaluated before this script runs.
#>
param(
    [int]$Number = 3,
    [string]$SrcDir = "wallpapers-src",
    [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$OutDir = "$OutDir".Trim().Trim('"').TrimEnd('\', '/')
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root $SrcDir
$bundleDir = Join-Path $root "src\Lively\Lively\Bundle\wallpapers"
$required = @("index.html", "app.js", "LivelyInfo.json", "LivelyProperties.json")

if (-not (Test-Path $src)) { throw "source folder not found at $src" }
New-Item -ItemType Directory -Force -Path $bundleDir | Out-Null
$zipPath = Join-Path $bundleDir "$Number.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$folders = Get-ChildItem $src -Directory | Sort-Object Name
if (-not $folders) { throw "No wallpaper folders in $src" }

$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($folder in $folders) {
        foreach ($file in $required) {
            $path = Join-Path $folder.FullName $file
            if (-not (Test-Path $path)) { throw "$($folder.Name): missing $file" }
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip, $path, "$($folder.Name)\$file",
                [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
        $previewPng = Join-Path $folder.FullName "preview.png"
        $previewB64 = Join-Path $folder.FullName "preview.png.b64"
        if (Test-Path $previewPng) {
            [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $zip, $previewPng, "$($folder.Name)\preview.png",
                [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
        } elseif (Test-Path $previewB64) {
            $bytes = [Convert]::FromBase64String((Get-Content $previewB64 -Raw))
            $entry = $zip.CreateEntry("$($folder.Name)\preview.png",
                [System.IO.Compression.CompressionLevel]::Optimal)
            $stream = $entry.Open()
            try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
        } else {
            throw "$($folder.Name): missing preview.png / preview.png.b64"
        }
    }
} finally {
    $zip.Dispose()
}

Write-Host "Built $zipPath from $($folders.Count) wallpapers"

if ($OutDir) {
    $destDir = Join-Path $OutDir "Bundle\wallpapers"
    New-Item -ItemType Directory -Force -Path $destDir | Out-Null
    Copy-Item $zipPath (Join-Path $destDir "$Number.zip") -Force
    Write-Host "Copied $Number.zip to $destDir"
}
