#Requires -Version 7.0

$script:Poe2DbLocalePathMap = [ordered]@{
    "zh-TW" = "tw"
    "zh-CN" = "cn"
    "en"    = "us"
}

$script:Poe2DbBaseUrl = "https://poe2db.tw"

function Get-Poe2DbSupportedLocales {
    return @($script:Poe2DbLocalePathMap.Keys)
}

function Get-Poe2DbLocalePath([string]$Locale) {
    if (-not $script:Poe2DbLocalePathMap.Contains($Locale)) {
        throw "Unsupported locale '$Locale'. Expected: $(Get-Poe2DbSupportedLocales -join ', ')"
    }
    return $script:Poe2DbLocalePathMap[$Locale]
}

function Build-Poe2DbUrl {
    param(
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$Slug,
        [string]$Fragment = ""
    )

    $localePath = Get-Poe2DbLocalePath $Locale
    $url = "$($script:Poe2DbBaseUrl)/$localePath/$Slug"
    if ($Fragment -ne "") {
        $url = "$url#$Fragment"
    }
    return $url
}

function Convert-Poe2dbHtmlText([string]$Text) {
    if ($null -eq $Text) {
        return ""
    }
    $withBreaks = $Text -replace '(?i)<br\s*/?>', "`n"
    return [System.Net.WebUtility]::HtmlDecode(($withBreaks -replace "<[^>]+>", "")).Trim()
}

function Get-Poe2DbPropertyText([string]$Html, [string]$Label) {
    $pattern = "(?s)<div class=""property"">\s*$([regex]::Escape($Label))\s*:\s*<span[^>]*>(.*?)</span></div>"
    $match = [regex]::Match($Html, $pattern)
    if ($match.Success) {
        return Convert-Poe2dbHtmlText $match.Groups[1].Value
    }
    return ""
}

function New-Poe2DbFetchContext {
    param(
        [Parameter(Mandatory = $true)][string]$StagingDir,
        [string[]]$Locales = @("zh-TW", "zh-CN", "en"),
        [switch]$SmokeTest,
        [switch]$RetryFailed,
        [string[]]$SelectedDomains = @("areas", "skills", "item-bases", "modifiers"),
        [int]$DelayMilliseconds = 120
    )

    foreach ($locale in $Locales) {
        $null = Get-Poe2DbLocalePath $locale
    }

    $resolvedStagingDir = if ([System.IO.Path]::IsPathRooted($StagingDir)) {
        $StagingDir
    } else {
        Join-Path (Get-Location) $StagingDir
    }

    New-Item -ItemType Directory -Path $resolvedStagingDir -Force | Out-Null

    return [ordered]@{
        StagingDir        = $resolvedStagingDir
        Locales           = @($Locales)
        SmokeTest         = [bool]$SmokeTest
        RetryFailed       = [bool]$RetryFailed
        RetryQueue        = @()
        RunStartedAt      = ""
        SelectedDomains   = @($SelectedDomains)
        DelayMilliseconds = $DelayMilliseconds
        StartedAt         = (Get-Date).ToUniversalTime().ToString("o")
        Errors            = New-Object System.Collections.Generic.List[object]
        Summaries         = New-Object System.Collections.Generic.List[object]
        HardFailureCount  = 0
        SkippedCount      = 0
        DiscoveredTotal   = 0
        CompletedCount    = 0
        FetchFailureCount = 0
        ParseFailureCount = 0
        CurrentPhase      = ""
        CurrentLocale     = ""
        CurrentMessage    = ""
        DiscoveryComplete = $false
        Plans             = @{}
        PageKeyUnions     = @{}
        PageCoverageGaps  = @()
        PageCoverageExtras = @()
        ProgressLastFlushUtc  = [DateTime]::UtcNow
        ProgressPendingWrites = 0
        ProgressSeededPaths   = $null
    }
}

function New-Poe2DbSlugList {
    param([string[]]$Initial = @())

    $list = New-Object System.Collections.Generic.List[string]
    foreach ($item in @($Initial)) {
        if ($item -ne "") {
            [void]$list.Add([string]$item)
        }
    }
    return ,$list
}

function Add-Poe2DbUniqueSlug {
    param(
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [System.Collections.Generic.List[string]]$List,
        [Parameter(Mandatory = $true)][string]$Slug
    )

    if ($Slug -ne "" -and -not $List.Contains($Slug)) {
        [void]$List.Add($Slug)
    }
}

function Test-Poe2DbArtifactComplete {
    param(
        [Parameter(Mandatory = $true)][string]$StagingDir,
        [Parameter(Mandatory = $true)][string]$RelativePath
    )

    $path = Join-Path $StagingDir $RelativePath
    if (-not (Test-Path -LiteralPath $path)) {
        return $false
    }

    try {
        $headLength = 4096
        $head = ""
        $stream = [System.IO.File]::Open($path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        try {
            $buffer = New-Object byte[] $headLength
            $read = $stream.Read($buffer, 0, $headLength)
            if ($read -gt 0) {
                $head = [System.Text.Encoding]::UTF8.GetString($buffer, 0, $read)
            }
        } finally {
            $stream.Dispose()
        }

        if ($head -match '"rowCount"\s*:\s*([1-9]\d*)') {
            return $true
        }
        if ($head -match '"rows"\s*:\s*\[\s*\S') {
            return $true
        }

        $raw = [System.IO.File]::ReadAllText($path)
        $json = $raw | ConvertFrom-Json
        if ($null -eq $json.meta) {
            return $false
        }
        $rows = @($json.rows)
        return ($json.meta.rowCount -gt 0) -or ($rows.Count -gt 0)
    } catch {
        return $false
    }
}

function Add-Poe2DbFetchError {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Domain,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$SourceUrl,
        [Parameter(Mandatory = $true)][string]$Message,
        [ValidateSet("fetch", "parse")]
        [string]$ErrorKind = "parse",
        [switch]$Hard
    )

    $entry = [ordered]@{
        domain    = $Domain
        locale    = $Locale
        sourceUrl = $SourceUrl
        message   = $Message
        errorKind = $ErrorKind
        hard      = [bool]$Hard
        at        = (Get-Date).ToUniversalTime().ToString("o")
    }
    $Context.Errors.Add($entry)
    if ($ErrorKind -eq "fetch") {
        $Context.FetchFailureCount++
    } else {
        $Context.ParseFailureCount++
    }
    if ($Hard) {
        $Context.HardFailureCount++
    }
    $eventKind = if ($ErrorKind -eq "fetch") { "fetch_failed" } else { "parse_failed" }
    Add-Poe2DbFetchEvent `
        -Context $Context `
        -Kind $eventKind `
        -Domain $Domain `
        -Locale $Locale `
        -SourceUrl $SourceUrl `
        -Message $Message
    Write-Warning "[$Domain/$Locale] $Message ($SourceUrl)"
    Update-Poe2DbFetchProgress -Context $Context
}

function Start-Poe2DbDiscovery {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [string]$Message = "正在发现待抓取总量…"
    )

    $Context.DiscoveryComplete = $false
    $Context.DiscoveredTotal = 0
    $Context.Plans = @{}
    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "discover" -Message $Message
}

function Add-Poe2DbDiscoveryCount {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [int]$Count = 1
    )

    if ($Count -le 0) {
        return
    }
    $Context.DiscoveredTotal += $Count
    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "discover" `
        -Locale $Context.CurrentLocale `
        -Message $Context.CurrentMessage
}

function Complete-Poe2DbDiscovery {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $Context.DiscoveryComplete = $true
    $remaining = [Math]::Max(0, [int]$Context.DiscoveredTotal - [int]$Context.CompletedCount)
    $message = if ($null -ne $Context.ProgressSeededPaths) {
        "发现完成：已有 $($Context.CompletedCount) / $($Context.DiscoveredTotal) 项，待抓取 $remaining 项"
    } else {
        "发现完成，共 $($Context.DiscoveredTotal) 项待处理"
    }
    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "discover" `
        -Message $message
}

function Update-Poe2DbFetchProgress {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [switch]$ForceFlush
    )

    if (-not $ForceFlush) {
        $Context.ProgressPendingWrites = [int]$Context.ProgressPendingWrites + 1
        $elapsedMs = ([DateTime]::UtcNow - [DateTime]$Context.ProgressLastFlushUtc).TotalMilliseconds
        if ($Context.ProgressPendingWrites -lt 20 -and $elapsedMs -lt 500) {
            return
        }
    }

    $Context.ProgressPendingWrites = 0
    $Context.ProgressLastFlushUtc = [DateTime]::UtcNow
    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase $Context.CurrentPhase `
        -Locale $Context.CurrentLocale `
        -Message $Context.CurrentMessage
}

function Update-Poe2DbFetchStatus {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$State,
        [string]$Mode = "",
        [string]$Phase = "",
        [string]$Locale = "",
        [string]$Message = ""
    )

    if ($Phase -ne "") {
        $Context.CurrentPhase = $Phase
    }
    if ($Locale -ne "") {
        $Context.CurrentLocale = $Locale
    }
    if ($Message -ne "") {
        $Context.CurrentMessage = $Message
    }
    if ([int]$Context.CompletedCount -gt [int]$Context.DiscoveredTotal) {
        $Context.DiscoveredTotal = [int]$Context.CompletedCount
    }

    $payload = [ordered]@{
        state             = $State
        mode              = if ($Context.SmokeTest) { "smoke" } else { "full" }
        phase             = $Context.CurrentPhase
        locale            = $Context.CurrentLocale
        message           = $Context.CurrentMessage
        startedAt         = $Context.StartedAt
        updatedAt         = (Get-Date).ToUniversalTime().ToString("o")
        selectedDomains   = @($Context.SelectedDomains)
        discoveredTotal   = [int]$Context.DiscoveredTotal
        discoveryComplete = [bool]$Context.DiscoveryComplete
        completedCount    = [int]$Context.CompletedCount
        fetchFailureCount = [int]$Context.FetchFailureCount
        parseFailureCount = [int]$Context.ParseFailureCount
        pendingCount      = [Math]::Max(0, [int]$Context.DiscoveredTotal - [int]$Context.CompletedCount - [int]$Context.FetchFailureCount - [int]$Context.ParseFailureCount)
    }

    $statusPath = Join-Path $Context.StagingDir "fetch-status.json"
    try {
        Write-Utf8NoBomLfFile -Path $statusPath -Content ($payload | ConvertTo-Json -Depth 4)
    } catch {
        Write-Warning "Failed to write fetch status '$statusPath': $($_.Exception.Message)"
    }
    try {
        Sync-Poe2DbFetchRun -Context $Context -LastState $State
    } catch {
        Write-Warning "Failed to write fetch run metadata: $($_.Exception.Message)"
    }
}

function Write-Utf8NoBomLfFile {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Content
    )

    $directory = Split-Path -Parent $Path
    if ($directory -ne "") {
        New-Item -ItemType Directory -Path $directory -Force | Out-Null
    }

    $normalized = ($Content -replace "`r`n", "`n").TrimEnd("`n") + "`n"
    $encoding = [System.Text.UTF8Encoding]::new($false)
    $tempPath = "$Path.tmp-$([System.Guid]::NewGuid().ToString('N'))"
    [System.IO.File]::WriteAllText($tempPath, $normalized, $encoding)

    $lastError = $null
    for ($attempt = 1; $attempt -le 20; $attempt++) {
        try {
            [System.IO.File]::Move($tempPath, $Path, $true)
            return
        } catch {
            $lastError = $_
            Start-Sleep -Milliseconds ([Math]::Min(50 * $attempt, 300))
        }
    }

    try {
        if (Test-Path -LiteralPath $tempPath) {
            Remove-Item -LiteralPath $tempPath -Force
        }
    } catch {
        # Best effort cleanup; surface the original write/replace error below.
    }
    $message = if ($null -ne $lastError) {
        $lastError.Exception.Message
    } else {
        "Unknown write failure"
    }
    throw "Failed to move temp file '$tempPath' to '$Path': $message"
}

function Write-Poe2DbStagingArtifact {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Domain,
        [Parameter(Mandatory = $true)][string]$RelativePath,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$SourceUrl,
        [Parameter(Mandatory = $true)][string]$SourceSlug,
        [string]$SourcePage = "",
        [Parameter(Mandatory = $true)]$Rows
    )

    $localePath = Get-Poe2DbLocalePath $Locale
    $artifactPath = Join-Path $Context.StagingDir $RelativePath
    $artifactDir = Split-Path -Parent $artifactPath
    New-Item -ItemType Directory -Path $artifactDir -Force | Out-Null

    $rowArray = @(
        if ($null -eq $Rows) { @() }
        elseif ($Rows -is [string]) { @($Rows) }
        else { @($Rows) }
    )

    if (Test-Poe2DbSkipForRetryOnly -Context $Context -SourceUrl $SourceUrl -RelativePath $RelativePath) {
        return $artifactPath
    }

    Test-Poe2DbFetchCancelled -Context $Context

    $payload = [ordered]@{
        meta = [ordered]@{
            domain     = $Domain
            locale     = $Locale
            localePath = $localePath
            sourceUrl  = $SourceUrl
            sourceSlug = $SourceSlug
            sourcePage = if ($SourcePage -ne "") { $SourcePage } else { $SourceSlug }
            fetchedAt  = (Get-Date).ToUniversalTime().ToString("o")
            rowCount   = $rowArray.Count
        }
        rows = $rowArray
    }

    Write-Utf8NoBomLfFile -Path $artifactPath -Content ($payload | ConvertTo-Json -Depth 12)
    Register-Poe2DbRetrySuccess -Context $Context -SourceUrl $SourceUrl -RelativePath $RelativePath

    $shouldIncrement = $true
    if (-not $Context.RetryFailed -and $null -ne $Context.ProgressSeededPaths) {
        $shouldIncrement = -not $Context.ProgressSeededPaths.Contains($RelativePath)
    }
    if ($shouldIncrement) {
        $Context.CompletedCount++
        if ($null -ne $Context.ProgressSeededPaths) {
            [void]$Context.ProgressSeededPaths.Add($RelativePath)
        }
    }

    Add-Poe2DbFetchEvent `
        -Context $Context `
        -Kind "completed" `
        -Domain $Domain `
        -Locale $Locale `
        -SourceUrl $SourceUrl `
        -RelativePath $RelativePath `
        -DiscoveredFrom $SourcePage
    Update-Poe2DbFetchProgress -Context $Context
    return $artifactPath
}

function Test-Poe2DbFetchCancelled {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $cancelPath = Join-Path $Context.StagingDir "fetch-cancel.flag"
    if (Test-Path -LiteralPath $cancelPath) {
        throw [System.OperationCanceledException]::new("Fetch cancelled by user")
    }
}

function Invoke-Poe2DbRequest {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Url
    )

    try {
        Test-Poe2DbFetchCancelled -Context $Context
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing
        if ($Context.DelayMilliseconds -gt 0) {
            $remaining = [int]$Context.DelayMilliseconds
            while ($remaining -gt 0) {
                Test-Poe2DbFetchCancelled -Context $Context
                $chunk = [Math]::Min($remaining, 200)
                Start-Sleep -Milliseconds $chunk
                $remaining -= $chunk
            }
        }
        return $response.Content
    } catch {
        throw "HTTP request failed for $Url`: $($_.Exception.Message)"
    }
}

function Write-Poe2DbFetchManifest {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$State
    )

    $manifest = [ordered]@{
        fetchedAt        = (Get-Date).ToUniversalTime().ToString("o")
        startedAt        = $Context.StartedAt
        mode             = if ($Context.SmokeTest) { "smoke" } else { "full" }
        state            = $State
        locales          = @($Context.Locales)
        selectedDomains  = @($Context.SelectedDomains)
        discoveredTotal   = [int]$Context.DiscoveredTotal
        discoveryComplete = [bool]$Context.DiscoveryComplete
        completedCount    = [int]$Context.CompletedCount
        fetchFailureCount = [int]$Context.FetchFailureCount
        parseFailureCount = [int]$Context.ParseFailureCount
        summaries         = @($Context.Summaries.ToArray())
        errors           = @($Context.Errors.ToArray())
        errorCount       = $Context.Errors.Count
        hardFailureCount = $Context.HardFailureCount
        pageCoverageGaps = @($Context.PageCoverageGaps)
        pageCoverageExtras = @($Context.PageCoverageExtras)
    }

    $manifestPath = Join-Path $Context.StagingDir "fetch-manifest.json"
    Write-Utf8NoBomLfFile -Path $manifestPath -Content ($manifest | ConvertTo-Json -Depth 8)
    return $manifestPath
}


function Test-Poe2DbLocaleCoverage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [switch]$Hard
    )

    if ($Context.SmokeTest -or $Context.RetryFailed) {
        return
    }

    $byDomain = @{}
    foreach ($summary in @($Context.Summaries)) {
        $domain = [string]$summary.domain
        $locale = [string]$summary.locale
        if (-not $byDomain.ContainsKey($domain)) {
            $byDomain[$domain] = @{}
        }
        $current = 0
        if ($byDomain[$domain].ContainsKey($locale)) {
            $current = [int]$byDomain[$domain][$locale]
        }
        $byDomain[$domain][$locale] = $current + [int]$summary.rowCount
    }

    foreach ($domain in @($byDomain.Keys)) {
        $max = 0
        $counts = @{}
        foreach ($locale in @($Context.Locales)) {
            $count = 0
            if ($byDomain[$domain].ContainsKey($locale)) {
                $count = [int]$byDomain[$domain][$locale]
            }
            $counts[$locale] = $count
            if ($count -gt $max) {
                $max = $count
            }
        }
        if ($max -le 0) {
            continue
        }
        foreach ($locale in @($Context.Locales)) {
            $count = [int]$counts[$locale]
            if ($count -ge $max) {
                continue
            }
            $message = "Locale coverage gap: $domain/$locale has $count rows, expected $max (match other locales)"
            $errorDomain = ($domain -split "-")[0]
            Add-Poe2DbFetchError `
                -Context $Context `
                -Domain $errorDomain `
                -Locale $locale `
                -SourceUrl "locale-coverage://$domain" `
                -Message $message `
                -ErrorKind parse `
                -Hard:$Hard
        }
    }
}

function Add-Poe2DbFetchSummary {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Domain,
        [Parameter(Mandatory = $true)][string]$Locale,
        [int]$ArtifactCount = 0,
        [int]$RowCount = 0
    )

    $Context.Summaries.Add([ordered]@{
        domain        = $Domain
        locale        = $Locale
        artifactCount = $ArtifactCount
        rowCount      = $RowCount
    })
}
