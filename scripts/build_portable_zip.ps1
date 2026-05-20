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
$productSlug = "PoE2-Area-Overlay-$version-win64"
$exeSource = Join-Path $RepoRoot "src-tauri\target\release\poe2-area-overlay.exe"
$stageRoot = Join-Path $RepoRoot $OutputRoot
$stageDir = Join-Path $stageRoot $productSlug
$zipPath = Join-Path $stageRoot "$productSlug.zip"

if (-not $SkipBuild) {
    Write-Host "Running release build (npm run tauri -- build)..."
    npm.cmd run tauri -- build
    if ($LASTEXITCODE -ne 0) {
        throw "Tauri build failed with exit code $LASTEXITCODE"
    }
}

if (-not (Test-Path -LiteralPath $exeSource)) {
    throw @"
Release exe not found:
  $exeSource
Close any running overlay, then rerun without -SkipBuild, or run:
  npm.cmd run tauri -- build
"@
}

Write-Host "Staging portable layout in $stageDir"
if (Test-Path -LiteralPath $stageDir) {
    Remove-Item -LiteralPath $stageDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stageDir | Out-Null

Copy-Item -LiteralPath $exeSource -Destination (Join-Path $stageDir "poe2-area-overlay.exe")

$dataDest = Join-Path $stageDir "data"
New-Item -ItemType Directory -Force -Path $dataDest | Out-Null

Write-Host "Copying data/ (excluding local-only files)..."
$dataSource = Join-Path $RepoRoot "data"
Get-ChildItem -LiteralPath $dataSource -Force | ForEach-Object {
    if ($_.Name -eq "profile") {
        New-Item -ItemType Directory -Force -Path (Join-Path $dataDest "profile") | Out-Null
        return
    }
    if ($_.Name -in @("settings.json", "catalog.db")) {
        return
    }
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $dataDest $_.Name) -Recurse -Force
}

New-Item -ItemType Directory -Force -Path (Join-Path $stageDir "logs") | Out-Null

$readmePath = Join-Path $stageDir "README.txt"
@(
    "PoE2 Area Overlay $version (Windows x64, portable)"
    ""
    "1. Enable game logging: Settings > Interface > Write log file"
    "2. Run poe2-area-overlay.exe"
    "3. Press F10, detect or set Client.txt path, save"
    ""
    "Full guide (online): docs/USER_GUIDE.md in the source repository."
    "User settings are stored in data/settings.json (created on first save)."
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
