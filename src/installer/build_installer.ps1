#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Builds the Wicked Wallpaper installer (MSI)

.DESCRIPTION
    Builds the Wicked Wallpaper application and creates an MSI installer using WiX Toolset.

.PARAMETER Configuration
    Build configuration (Release/Debug). Default: Release

.PARAMETER Platform
    Target platform (x64/AnyCPU). Default: x64

.PARAMETER OutputDir
    Output directory for the installer. Default: ./output

.PARAMETER Version
    Version number for the installer. Default: 2.2.1.5

.EXAMPLE
    .\build_installer.ps1 -Configuration Release -Platform x64 -Version 2.2.1.5
#>

param(
    [Parameter(Mandatory=$false)]
    [ValidateSet('Release', 'Debug')]
    [string]$Configuration = 'Release',

    [Parameter(Mandatory=$false)]
    [ValidateSet('x64', 'AnyCPU')]
    [string]$Platform = 'x64',

    [Parameter(Mandatory=$false)]
    [string]$OutputDir = 'output',

    [Parameter(Mandatory=$false)]
    [string]$Version = '2.2.1.5'
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$RootDir = Split-Path -Parent $ScriptDir
$SolutionDir = "$RootDir\src"
$InstallerDir = "$ScriptDir"

Write-Host "===========================================" -ForegroundColor Cyan
Write-Host "Wicked Wallpaper Installer Builder" -ForegroundColor Cyan
Write-Host "===========================================" -ForegroundColor Cyan
Write-Host "Configuration: $Configuration" -ForegroundColor Green
Write-Host "Platform: $Platform" -ForegroundColor Green
Write-Host "Version: $Version" -ForegroundColor Green
Write-Host "Output: $OutputDir" -ForegroundColor Green
Write-Host ""

# Check for WiX Toolset (dotnet global tool or installed)
$wixPath = "$env:USERPROFILE\.dotnet\tools\wix.exe"
if (-not (Test-Path $wixPath)) {
    $wixPath = "C:\Program Files (x86)\WiX Toolset v4.0\bin\wix.exe"
}
if (-not (Test-Path $wixPath)) {
    $wixPath = "C:\Program Files\WiX Toolset v4.0\bin\wix.exe"
}
if (-not (Test-Path $wixPath)) {
    Write-Error "WiX Toolset v4.0 not found. Please install WiX Toolset v4.0 from https://wixtoolset.org/ or run 'dotnet tool install --global wix'"
    exit 1
}
Write-Host "Found WiX Toolset at: $wixPath" -ForegroundColor Green

# Restore NuGet packages
Write-Host "Restoring NuGet packages..." -ForegroundColor Yellow
dotnet restore "$SolutionDir\Lively.sln" --verbosity quiet
if ($LASTEXITCODE -ne 0) {
    Write-Error "NuGet restore failed"
    exit 1
}
Write-Host "NuGet restore completed" -ForegroundColor Green

# Build the solution
Write-Host "Building solution ($Configuration/$Platform)..." -ForegroundColor Yellow
dotnet build "$SolutionDir\Lively.sln" -c $Configuration -p:Platform=$Platform --no-restore --verbosity quiet
if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed"
    exit 1
}
Write-Host "Build completed successfully" -ForegroundColor Green

# Build the installer
Write-Host "Building MSI installer..." -ForegroundColor Yellow
$outputPath = Join-Path $RootDir $OutputDir
if (-not (Test-Path $outputPath)) {
    New-Item -ItemType Directory -Path $outputPath -Force | Out-Null
}

$installerName = "WickedWallpaper_${Version}_${Platform}.msi"
$installerPath = Join-Path $outputPath $installerName

$msbuildArgs = @(
    "$InstallerDir\WickedWallpaperInstaller.wixproj",
    "/p:Configuration=$Configuration",
    "/p:Platform=$Platform",
    "/p:Version=$Version",
    "/p:OutputPath=$outputPath",
    "/t:Rebuild",
    "/verbosity:minimal"
)

& $wixPath build $msbuildArgs
if ($LASTEXITCODE -ne 0) {
    Write-Error "Installer build failed"
    exit 1
}

if (Test-Path $installerPath) {
    Write-Host "===========================================" -ForegroundColor Cyan
    Write-Host "Installer built successfully!" -ForegroundColor Green
    Write-Host "Location: $installerPath" -ForegroundColor Green
    Write-Host "Size: $([math]::Round((Get-Item $installerPath).Length / 1MB, 2)) MB" -ForegroundColor Green
    Write-Host "===========================================" -ForegroundColor Cyan
} else {
    Write-Error "Installer not found at expected path: $installerPath"
    exit 1
}

# Create desktop shortcut helper script
$shortcutScript = @"
# Wicked Wallpaper - Create Desktop Shortcut
# Run this after installation to create a desktop shortcut

`$shell = New-Object -ComObject WScript.Shell
`$shortcutPath = [Environment]::GetFolderPath('Desktop') + '\Wicked Wallpaper.lnk'
`$targetPath = '${env:ProgramFiles}\Wicked Wallpaper\Lively.exe'
`$shortcut = `$shell.CreateShortcut(`$shortcutPath)
`$shortcut.TargetPath = `$targetPath
`$shortcut.WorkingDirectory = '${env:ProgramFiles}\Wicked Wallpaper'
`$shortcut.IconLocation = "`$targetPath, 0"
`$shortcut.Description = 'Live wallpapers for Windows'
`$shortcut.Save()
Write-Host "Desktop shortcut created at: `$shortcutPath"
"@

$shortcutScriptPath = Join-Path $outputDir "CreateDesktopShortcut.ps1"
$shortcutScript | Set-Content $shortcutScriptPath -Encoding UTF8

Write-Host "Created helper script: $shortcutScriptPath" -ForegroundColor Green
Write-Host "===========================================" -ForegroundColor Cyan

exit 0