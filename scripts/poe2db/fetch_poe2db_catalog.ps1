#Requires -Version 7.0

param(
    [string]$StagingDir = "data/stage/fetch",
    [string[]]$Locales = @("zh-TW", "zh-CN", "en"),
    [string[]]$Domains = @("all"),
    [switch]$SmokeTest,
    [switch]$Full,
    [switch]$RetryFailed,
    [int]$DelayMilliseconds = 120
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $RepoRoot

. (Join-Path (Split-Path -Parent $PSScriptRoot) "_InitializeUtf8Console.ps1")
. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")
. (Join-Path $PSScriptRoot "Poe2DbFetchRun.ps1")
. (Join-Path $PSScriptRoot "Fetch-Areas.ps1")
. (Join-Path $PSScriptRoot "Fetch-Skills.ps1")
. (Join-Path $PSScriptRoot "Fetch-ItemBases.ps1")
. (Join-Path $PSScriptRoot "Fetch-Modifiers.ps1")
. (Join-Path $PSScriptRoot "Poe2DbFetchPages.ps1")
. (Join-Path $PSScriptRoot "Poe2DbLocaleSync.ps1")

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
    $hasRecoverableIssues = $Context.HardFailureCount -gt 0 -or $remainingGaps -gt 0
    $finalState = "completed"
    $finalMessage = if ($hasRecoverableIssues) {
        "Fetch orchestration finished with recoverable fetch/parse issues"
    } else {
        "Fetch orchestration finished"
    }
    Update-Poe2DbFetchProgress -Context $Context -ForceFlush
    Update-Poe2DbFetchStatus -Context $Context -State $finalState -Phase "done" -Message $finalMessage
    $manifestPath = ""
    try {
        $manifestPath = Write-Poe2DbFetchManifest -Context $Context -State $finalState
    } catch {
        Write-Warning "Failed to write fetch manifest: $($_.Exception.Message)"
    }

    Write-Host "Wrote staging to: $($Context.StagingDir)"
    if ($manifestPath -ne "") {
        Write-Host "Manifest: $manifestPath"
    }
    Write-Host "Mode: $(if ($Context.SmokeTest) { 'smoke' } else { 'full' })$(if ($Context.RetryFailed) { ' retry-failed' } else { '' })"
    Write-Host "Domains: $($selectedDomains -join ', ')"

    Write-Host "Hard failures: $($Context.HardFailureCount)"
} catch {
    if ($_.Exception -is [System.OperationCanceledException]) {
        Update-Poe2DbFetchStatus -Context $Context -State "cancelled" -Phase "done" -Message "Fetch cancelled by user"
        try {
            Write-Poe2DbFetchManifest -Context $Context -State "cancelled" | Out-Null
        } catch {
            Write-Warning "Failed to write cancelled fetch manifest: $($_.Exception.Message)"
        }
        exit 130
    }
    Update-Poe2DbFetchStatus -Context $Context -State "failed" -Phase "error" -Message $_.Exception.Message
    try {
        Write-Poe2DbFetchManifest -Context $Context -State "failed" | Out-Null
    } catch {
        Write-Warning "Failed to write failed fetch manifest: $($_.Exception.Message)"
    }
    Write-Error $_.Exception.Message
    exit 1
}
