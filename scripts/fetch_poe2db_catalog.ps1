#Requires -Version 7.0

param(
    [string]$StagingDir = "data/poe2db-staging",
    [string[]]$Locales = @("zh-TW", "zh-CN", "en"),
    [string[]]$Domains = @("all"),
    [switch]$SmokeTest,
    [switch]$Full,
    [switch]$RetryFailed,
    [int]$DelayMilliseconds = 120
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

. (Join-Path $PSScriptRoot "_InitializeUtf8Console.ps1")
. (Join-Path $PSScriptRoot "poe2db/Poe2DbCommon.ps1")
. (Join-Path $PSScriptRoot "poe2db/Poe2DbFetchRun.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Areas.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Skills.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-ItemBases.ps1")
. (Join-Path $PSScriptRoot "poe2db/Fetch-Modifiers.ps1")
. (Join-Path $PSScriptRoot "poe2db/Poe2DbFetchPages.ps1")
. (Join-Path $PSScriptRoot "poe2db/Poe2DbLocaleSync.ps1")

function Expand-Poe2DbStringArray {
    param([string[]]$Values)
    $expanded = @()
    foreach ($value in $Values) {
        if ([string]::IsNullOrWhiteSpace($value)) {
            continue
        }
        if ($value.Contains(",")) {
            $expanded += @($value -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        } else {
            $expanded += $value.Trim()
        }
    }
    return @($expanded)
}

$allowedDomains = @("all", "areas", "skills", "item-bases", "modifiers")
$Domains = @(Expand-Poe2DbStringArray -Values $Domains) | Where-Object { $_ -in $allowedDomains }
$Locales = @(Expand-Poe2DbStringArray -Values $Locales)
if ($Domains.Count -eq 0) {
    $Domains = @("all")
}
if ($Locales.Count -eq 0) {
    $Locales = @("zh-TW", "zh-CN", "en")
}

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
    -RetryFailed:$RetryFailed `
    -SelectedDomains $selectedDomains `
    -DelayMilliseconds $DelayMilliseconds

$retryLabel = if ($RetryFailed) { " (retry failed)" } else { "" }
Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "init" -Message "Starting poe2db fetch orchestration$retryLabel"

try {
    if ($RetryFailed) {
        Initialize-Poe2DbRetryFailedRun -Context $Context
    } else {
        Initialize-Poe2DbFetchRun -Context $Context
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

        Merge-Poe2DbAllDiscoveryUnions -Context $Context

        if ($selectedDomains -contains "areas" -and -not $Context.SmokeTest) {
            Update-Poe2DbAreasMapPageUnion -Context $Context
        }
        Initialize-Poe2DbIncrementalProgress -Context $Context

        Complete-Poe2DbDiscovery -Context $Context
    }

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

    Update-Poe2DbFetchProgress -Context $Context -ForceFlush

    Invoke-Poe2DbLocalePageRepair -Context $Context

    Test-Poe2DbLocalePageParity -Context $Context

    if (-not $Context.RetryFailed) {
        Sync-Poe2DbFetchProgressFromDisk -Context $Context | Out-Null
    }

    $remainingGaps = @($Context.PageCoverageGaps).Count
    $finalState = if ($Context.HardFailureCount -gt 0 -or $remainingGaps -gt 0) { "failed" } else { "completed" }
    Update-Poe2DbFetchProgress -Context $Context -ForceFlush
    Update-Poe2DbFetchStatus -Context $Context -State $finalState -Phase "done" -Message "Fetch orchestration finished"
    $manifestPath = Write-Poe2DbFetchManifest -Context $Context -State $finalState

    Write-Host "Wrote staging to: $($Context.StagingDir)"
    Write-Host "Manifest: $manifestPath"
    Write-Host "Mode: $(if ($Context.SmokeTest) { 'smoke' } else { 'full' })$(if ($Context.RetryFailed) { ' retry-failed' } else { '' })"
    Write-Host "Domains: $($selectedDomains -join ', ')"
    
    Write-Host "Hard failures: $($Context.HardFailureCount)"

    if ($Context.HardFailureCount -gt 0) {
        exit 1
    }
} catch {
    if ($_.Exception -is [System.OperationCanceledException]) {
        Update-Poe2DbFetchStatus -Context $Context -State "cancelled" -Phase "done" -Message "Fetch cancelled by user"
        Write-Poe2DbFetchManifest -Context $Context -State "cancelled" | Out-Null
        exit 130
    }
    Update-Poe2DbFetchStatus -Context $Context -State "failed" -Phase "error" -Message $_.Exception.Message
    Write-Poe2DbFetchManifest -Context $Context -State "failed" | Out-Null
    Write-Error $_.Exception.Message
    exit 1
}
