#Requires -Version 7.0

param(
    [switch]$SkipBuild,
    [string]$OutputRoot = "release"
)

. (Join-Path $PSScriptRoot '_InitializeUtf8Console.ps1')

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

function Get-TauriVersion {
    $confPath = Join-Path $RepoRoot "src-tauri\tauri.conf.json"
    $raw = Get-Content -LiteralPath $confPath -Raw -Encoding utf8
    if ($raw -match '"version"\s*:\s*"([^"]+)"') {
        return $Matches[1]
    }
    throw "Could not read version from $confPath"
}

$version = Get-TauriVersion
$productSlug = "PoE2-Overlay-Suite-$version-win64"
$overlayExeSource = Join-Path $RepoRoot "src-tauri\target-overlay\release\poe2-area-overlay.exe"
$managerExeSource = Join-Path $RepoRoot "src-tauri\target-bd-manager\release\poe2-bd-manager.exe"
$catalogDevExeSource = Join-Path $RepoRoot "src-tauri\target-catalog-dev\release\poe2-catalog-dev.exe"
$stageRoot = Join-Path $RepoRoot $OutputRoot
$stageDir = Join-Path $stageRoot $productSlug
$zipPath = Join-Path $stageRoot "$productSlug.zip"

if (-not $SkipBuild) {
    Write-Host "Running dual release build (npm run tauri -- build)..."
    npm.cmd run tauri -- build
    if ($LASTEXITCODE -ne 0) {
        throw "Tauri build failed with exit code $LASTEXITCODE"
    }
}

if (-not (Test-Path -LiteralPath $overlayExeSource)) {
    throw @"
Release overlay exe not found:
  $overlayExeSource
Close any running overlay, then rerun without -SkipBuild, or run:
  npm.cmd run tauri -- build
"@
}

if (-not (Test-Path -LiteralPath $managerExeSource)) {
    throw @"
Release BD Manager exe not found:
  $managerExeSource
Close any running BD Manager, then rerun without -SkipBuild, or run:
  npm.cmd run tauri -- build
"@
}

if (-not (Test-Path -LiteralPath $catalogDevExeSource)) {
    throw @"
Release Catalog Dev exe not found:
  $catalogDevExeSource
Close any running Catalog Dev, then rerun without -SkipBuild, or run:
  npm.cmd run tauri -- build
"@
}

Write-Host "Staging portable layout in $stageDir"
if (Test-Path -LiteralPath $stageDir) {
    Remove-Item -LiteralPath $stageDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

Copy-Item -LiteralPath $overlayExeSource -Destination (Join-Path $stageDir "poe2-area-overlay.exe")
Copy-Item -LiteralPath $managerExeSource -Destination (Join-Path $stageDir "poe2-bd-manager.exe")
Copy-Item -LiteralPath $catalogDevExeSource -Destination (Join-Path $stageDir "poe2-catalog-dev.exe")

$catalogDbSource = Join-Path $RepoRoot "data\catalog.db"
if (-not (Test-Path -LiteralPath $catalogDbSource)) {
    throw @"
data/catalog.db not found (required for portable release).
Generate or publish catalog.db via PoE2 Catalog Dev, or copy a built DB into:
  $catalogDbSource
"@
}

$dataDest = Join-Path $stageDir "data"
New-Item -ItemType Directory -Force -Path $dataDest | Out-Null

Write-Host "Copying data/ (excluding local-only files)..."
$dataSource = Join-Path $RepoRoot "data"
Get-ChildItem -LiteralPath $dataSource -Force | ForEach-Object {
    if ($_.Name -eq "profile") {
        New-Item -ItemType Directory -Force -Path (Join-Path $dataDest "profile") | Out-Null
        return
    }
    if ($_.Name -eq "settings.json") {
        return
    }
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $dataDest $_.Name) -Recurse -Force
}

New-Item -ItemType Directory -Force -Path (Join-Path $stageDir "logs") | Out-Null

$readmePath = Join-Path $stageDir "README.txt"
@(
    "PoE2 Overlay Suite $version (Windows x64, portable)"
    ""
    "Includes:"
    "  poe2-area-overlay.exe  - in-game transparent overlay (reads Client.txt)"
    "  poe2-bd-manager.exe    - desktop app to browse/edit data/build/*.json (WIP UI)"
    "  poe2-catalog-dev.exe   - developer catalog browser for data/catalog.db"
    ""
    "Overlay:"
    "  1. Enable game logging: Settings > Interface > Write log file"
    "  2. Run poe2-area-overlay.exe"
    "  3. Click the gear button (hold Alt if the overlay ignores the mouse), detect or set Client.txt path, save"
    ""
    "BD Manager:"
    "  1. Run poe2-bd-manager.exe (shares the data/ folder beside the exes)"
    ""
    "Catalog Dev:"
    "  1. Run poe2-catalog-dev.exe to inspect catalog.db areas data"
    ""
    "Full guide (online): docs/USER_GUIDE.md in the source repository."
    "User settings are stored in data/settings.json (created on first save)."
    "App logs: logs/overlay.log, logs/bd_manager.log, and logs/catalog_dev.log"
) | Set-Content -LiteralPath $readmePath -Encoding utf8

if (Test-Path -LiteralPath $zipPath) {
    Remove-Item -LiteralPath $zipPath -Force
}

Write-Host "Creating $zipPath"
Compress-Archive -LiteralPath $stageDir -DestinationPath $zipPath -CompressionLevel Optimal

$zipSizeMb = [math]::Round((Get-Item -LiteralPath $zipPath).Length / 1MB, 2)
Write-Host ""
Write-Host "Portable release ready:"
Write-Host "  Folder: $stageDir"
Write-Host "  Zip:    $zipPath ($zipSizeMb MB)"
Write-Host ""
Write-Host "Local test:"
Write-Host "  cd `"$stageDir`""
Write-Host "  .\poe2-area-overlay.exe"
Write-Host "  .\poe2-bd-manager.exe"
Write-Host "  .\poe2-catalog-dev.exe"
