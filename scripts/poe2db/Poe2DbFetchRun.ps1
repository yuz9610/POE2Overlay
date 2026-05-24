#Requires -Version 7.0

function Initialize-Poe2DbFetchRun {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $Context.RetryFailed = $false
    $Context.RetryQueue = @()
    $Context.RunStartedAt = $Context.StartedAt

    $run = [ordered]@{
        startedAt           = $Context.StartedAt
        updatedAt           = (Get-Date).ToUniversalTime().ToString("o")
        mode                = if ($Context.SmokeTest) { "smoke" } else { "full" }
        selectedDomains     = @($Context.SelectedDomains)
        locales             = @($Context.Locales)
        discoveredTotal     = 0
        completedCount      = 0
        fetchFailureCount   = 0
        parseFailureCount   = 0
        lastState           = "running"
    }

    $events = [ordered]@{ events = @() }
    Write-Poe2DbFetchRunFile -Context $Context -Run $run
    Write-Poe2DbFetchEventsFile -Context $Context -EventsPayload $events
}

function Initialize-Poe2DbRetryFailedRun {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $runPath = Join-Path $Context.StagingDir "fetch-run.json"
    if (-not (Test-Path -LiteralPath $runPath)) {
        throw "Cannot retry failed: fetch-run.json not found. Run a full fetch first."
    }

    $run = Get-Content -LiteralPath $runPath -Raw | ConvertFrom-Json
    $eventsPath = Join-Path $Context.StagingDir "fetch-events.json"
    $eventsPayload = if (Test-Path -LiteralPath $eventsPath) {
        Get-Content -LiteralPath $eventsPath -Raw | ConvertFrom-Json
    } else {
        [pscustomobject]@{ events = @() }
    }

    $failedEvents = @($eventsPayload.events | Where-Object {
        $_.kind -in @("fetch_failed", "parse_failed")
    })

    if ($failedEvents.Count -eq 0) {
        $manifestPath = Join-Path $Context.StagingDir "fetch-manifest.json"
        if (Test-Path -LiteralPath $manifestPath) {
            $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
            foreach ($errorEntry in @($manifest.errors)) {
                $kind = if ($errorEntry.errorKind -eq "fetch") { "fetch_failed" } else { "parse_failed" }
                $failedEvents += [pscustomobject]@{
                    kind         = $kind
                    domain       = $errorEntry.domain
                    locale       = $errorEntry.locale
                    sourceUrl    = $errorEntry.sourceUrl
                    relativePath = ""
                    message      = $errorEntry.message
                    at           = $errorEntry.at
                }
            }
        }
    }

    if ($failedEvents.Count -eq 0) {
        throw "Cannot retry failed: no failed fetch/parse events found."
    }

    $Context.RetryFailed = $true
    $Context.RetryQueue = @($failedEvents)
    $Context.RunStartedAt = [string]$run.startedAt
    $Context.StartedAt = [string]$run.startedAt
    $Context.DiscoveredTotal = [int]$run.discoveredTotal
    $Context.CompletedCount = [int]$run.completedCount
    $Context.FetchFailureCount = [int]$run.fetchFailureCount
    $Context.ParseFailureCount = [int]$run.parseFailureCount
    $Context.DiscoveryComplete = $true
    $Context.Errors = New-Object System.Collections.Generic.List[object]
    $Context.Summaries = New-Object System.Collections.Generic.List[object]
    $Context.HardFailureCount = 0

    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "init" `
        -Message "Retry failed: $($Context.RetryQueue.Count) items (discovered $($Context.DiscoveredTotal))"
}

function Write-Poe2DbFetchRunFile {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)]$Run
    )

    $runPath = Join-Path $Context.StagingDir "fetch-run.json"
    Write-Utf8NoBomLfFile -Path $runPath -Content ($Run | ConvertTo-Json -Depth 6)
}

function Write-Poe2DbFetchEventsFile {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)]$EventsPayload
    )

    $eventsPath = Join-Path $Context.StagingDir "fetch-events.json"
    Write-Utf8NoBomLfFile -Path $eventsPath -Content ($EventsPayload | ConvertTo-Json -Depth 8)
}

function Sync-Poe2DbFetchRun {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$LastState = "running"
    )

    $runPath = Join-Path $Context.StagingDir "fetch-run.json"
    $startedAt = if ($Context.RunStartedAt) { $Context.RunStartedAt } else { $Context.StartedAt }
    if (Test-Path -LiteralPath $runPath) {
        try {
            $existing = Get-Content -LiteralPath $runPath -Raw | ConvertFrom-Json
            if ($existing.startedAt) {
                $startedAt = [string]$existing.startedAt
            }
        } catch {
            # keep computed startedAt
        }
    }

    $run = [ordered]@{
        startedAt           = $startedAt
        updatedAt           = (Get-Date).ToUniversalTime().ToString("o")
        mode                = if ($Context.SmokeTest) { "smoke" } else { "full" }
        selectedDomains     = @($Context.SelectedDomains)
        locales             = @($Context.Locales)
        discoveredTotal     = [int]$Context.DiscoveredTotal
        completedCount      = [int]$Context.CompletedCount
        fetchFailureCount   = [int]$Context.FetchFailureCount
        parseFailureCount   = [int]$Context.ParseFailureCount
        lastState           = $LastState
    }
    Write-Poe2DbFetchRunFile -Context $Context -Run $run
}

function Add-Poe2DbFetchEvent {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][ValidateSet("completed", "fetch_failed", "parse_failed")]
        [string]$Kind,
        [Parameter(Mandatory = $true)][string]$Domain,
        [Parameter(Mandatory = $true)][string]$Locale,
        [string]$SourceUrl = "",
        [string]$RelativePath = "",
        [string]$DiscoveredFrom = "",
        [string]$Message = ""
    )

    $eventsPath = Join-Path $Context.StagingDir "fetch-events.json"
    $eventsPayload = [ordered]@{ events = @() }
    if (Test-Path -LiteralPath $eventsPath) {
        try {
            $existing = Get-Content -LiteralPath $eventsPath -Raw | ConvertFrom-Json
            $eventsPayload.events = @($existing.events)
        } catch {
            $eventsPayload.events = @()
        }
    }

    $entry = [ordered]@{
        kind           = $Kind
        domain         = $Domain
        locale         = $Locale
        sourceUrl      = $SourceUrl
        relativePath   = $RelativePath
        discoveredFrom = $DiscoveredFrom
        message        = $Message
        at             = (Get-Date).ToUniversalTime().ToString("o")
    }
    $eventsPayload.events += ,$entry
    Write-Poe2DbFetchEventsFile -Context $Context -EventsPayload $eventsPayload
}

function Test-Poe2DbRetryTarget {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$SourceUrl = "",
        [string]$RelativePath = ""
    )

    if (-not $Context.RetryFailed) {
        return $true
    }

    foreach ($item in @($Context.RetryQueue)) {
        if ($SourceUrl -ne "" -and [string]$item.sourceUrl -eq $SourceUrl) {
            return $true
        }
        if ($RelativePath -ne "" -and [string]$item.relativePath -eq $RelativePath) {
            return $true
        }
    }
    return $false
}

function Test-Poe2DbSkipForRetryOnly {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$SourceUrl = "",
        [string]$RelativePath = ""
    )

    if (-not $Context.RetryFailed) {
        return $false
    }
    return -not (Test-Poe2DbRetryTarget -Context $Context -SourceUrl $SourceUrl -RelativePath $RelativePath)
}

function Resolve-Poe2DbRetryTarget {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$SourceUrl = "",
        [string]$RelativePath = ""
    )

    foreach ($item in @($Context.RetryQueue)) {
        if ($SourceUrl -ne "" -and [string]$item.sourceUrl -eq $SourceUrl) {
            return $item
        }
        if ($RelativePath -ne "" -and [string]$item.relativePath -eq $RelativePath) {
            return $item
        }
    }
    return $null
}

function Register-Poe2DbRetrySuccess {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$SourceUrl = "",
        [string]$RelativePath = ""
    )

    if (-not $Context.RetryFailed) {
        return
    }

    $target = Resolve-Poe2DbRetryTarget -Context $Context -SourceUrl $SourceUrl -RelativePath $RelativePath
    if ($null -eq $target) {
        return
    }

    $kind = [string]$target.kind
    if ($kind -eq "fetch_failed") {
        $Context.FetchFailureCount = [Math]::Max(0, [int]$Context.FetchFailureCount - 1)
    } elseif ($kind -eq "parse_failed") {
        $Context.ParseFailureCount = [Math]::Max(0, [int]$Context.ParseFailureCount - 1)
    }
}
