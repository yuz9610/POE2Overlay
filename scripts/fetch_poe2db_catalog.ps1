#Requires -Version 7.0

param(
    [string]$StagingDir = "data/poe2db-staging",
    [string[]]$Locales = @("zh-TW", "zh-CN", "en"),
    [ValidateSet("all", "areas", "skills", "item-bases", "modifiers")]
    [string[]]$Domains = @("all"),
    [switch]$SmokeTest,
    [switch]$Full,
    [switch]$Resume,
    [int]$DelayMilliseconds = 120
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

. (Join-Path $PSScriptRoot "_InitializeUtf8Console.ps1")
. (Join-Path $PSScriptRoot "poe2db/Poe2DbCommon.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Areas.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Skills.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-ItemBases.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Modifiers.ps1")

if ($Full) {
    $SmokeTest = $false
} elseif (-not $PSBoundParameters.ContainsKey("SmokeTest")) {
    $SmokeTest = $true
}

$selectedDomains = if ($Domains -contains "all") {
    @("areas", "skills", "item-bases", "modifiers")
} else {
    @($Domains)
}

$Context = New-Poe2DbFetchContext `
    -StagingDir $StagingDir `
    -Locales $Locales `
    -SmokeTest:$SmokeTest `
    -Resume:$Resume `
    -SelectedDomains $selectedDomains `
    -DelayMilliseconds $DelayMilliseconds

$resumeLabel = if ($Resume) { " (resume)" } else { "" }
Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "init" -Message "Starting poe2db fetch orchestration$resumeLabel"

try {
    Start-Poe2DbDiscovery -Context $Context

    if ($selectedDomains -contains "areas") {
        Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "discover" -Message "发现区域待抓取总量"
        Discover-Poe2DbAreas -Context $Context
    }
    if ($selectedDomains -contains "skills") {
        Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "discover" -Message "发现技能待抓取总量"
        Discover-Poe2DbSkills -Context $Context
    }
    if ($selectedDomains -contains "item-bases") {
        Discover-Poe2DbItemBases -Context $Context
    }
    if ($selectedDomains -contains "modifiers") {
        Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "discover" -Message "发现词缀待抓取总量"
        Discover-Poe2DbModifiers -Context $Context
    }

    Complete-Poe2DbDiscovery -Context $Context

    Import-Poe2DbResumeProgress -Context $Context

    if ($selectedDomains -contains "areas") {
        Invoke-Poe2DbFetchAreas -Context $Context
    }
    if ($selectedDomains -contains "skills") {
        Invoke-Poe2DbFetchSkills -Context $Context
    }
    if ($selectedDomains -contains "item-bases") {
        Invoke-Poe2DbFetchItemBases -Context $Context
    }
    if ($selectedDomains -contains "modifiers") {
        Invoke-Poe2DbFetchModifiers -Context $Context
    }

    $finalState = if ($Context.HardFailureCount -gt 0) { "failed" } else { "completed" }
    Update-Poe2DbFetchStatus -Context $Context -State $finalState -Phase "done" -Message "Fetch orchestration finished"
    $manifestPath = Write-Poe2DbFetchManifest -Context $Context -State $finalState

    Write-Host "Wrote staging to: $($Context.StagingDir)"
    Write-Host "Manifest: $manifestPath"
    Write-Host "Mode: $(if ($Context.SmokeTest) { 'smoke' } else { 'full' })$(if ($Context.Resume) { ' resume' } else { '' })"
    Write-Host "Domains: $($selectedDomains -join ', ')"
    Write-Host "Skipped artifacts: $($Context.SkippedCount)"
    Write-Host "Hard failures: $($Context.HardFailureCount)"

    if ($Context.HardFailureCount -gt 0) {
        exit 1
    }
} catch {
    Update-Poe2DbFetchStatus -Context $Context -State "failed" -Phase "error" -Message $_.Exception.Message
    Write-Poe2DbFetchManifest -Context $Context -State "failed" | Out-Null
    Write-Error $_.Exception.Message
    exit 1
}
