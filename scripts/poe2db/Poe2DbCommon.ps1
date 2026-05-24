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
        [switch]$Resume,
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
        Resume            = [bool]$Resume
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

function Import-Poe2DbResumeProgress {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Resume) {
        return
    }

    $statusPath = Join-Path $Context.StagingDir "fetch-status.json"
    if (-not (Test-Path -LiteralPath $statusPath)) {
        return
    }

    try {
        $status = Get-Content -LiteralPath $statusPath -Raw | ConvertFrom-Json
    } catch {
        return
    }

    $Context.Errors = New-Object System.Collections.Generic.List[object]
    $Context.Summaries = New-Object System.Collections.Generic.List[object]
    $Context.HardFailureCount = 0
    $Context.FetchFailureCount = 0
    $Context.ParseFailureCount = 0
    $Context.CompletedCount = 0
    $Context.SkippedCount = 0

    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "init" `
        -Message "Resume: retrying incomplete artifacts (discovered $($Context.DiscoveredTotal) items)"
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
    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "discover" `
        -Message "发现完成，共 $($Context.DiscoveredTotal) 项待处理"
}

function Update-Poe2DbFetchProgress {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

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

    $payload = [ordered]@{
        state             = $State
        mode              = if ($Context.SmokeTest) { "smoke" } else { "full" }
        phase             = $Context.CurrentPhase
        locale            = $Context.CurrentLocale
        message           = $Context.CurrentMessage
        startedAt         = $Context.StartedAt
        updatedAt         = (Get-Date).ToUniversalTime().ToString("o")
        resume            = [bool]$Context.Resume
        selectedDomains   = @($Context.SelectedDomains)
        skippedCount      = [int]$Context.SkippedCount
        discoveredTotal   = [int]$Context.DiscoveredTotal
        discoveryComplete = [bool]$Context.DiscoveryComplete
        completedCount    = [int]$Context.CompletedCount
        fetchFailureCount = [int]$Context.FetchFailureCount
        parseFailureCount = [int]$Context.ParseFailureCount
    }

    $statusPath = Join-Path $Context.StagingDir "fetch-status.json"
    Write-Utf8NoBomLfFile -Path $statusPath -Content ($payload | ConvertTo-Json -Depth 4)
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
    [System.IO.File]::WriteAllText($Path, $normalized, [System.Text.UTF8Encoding]::new($false))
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

    if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $RelativePath)) {
        $Context.SkippedCount++
        Update-Poe2DbFetchProgress -Context $Context
        return $artifactPath
    }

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
    $Context.CompletedCount++
    Update-Poe2DbFetchProgress -Context $Context
    return $artifactPath
}

function Invoke-Poe2DbRequest {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Url
    )

    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing
        if ($Context.DelayMilliseconds -gt 0) {
            Start-Sleep -Milliseconds $Context.DelayMilliseconds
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
        resume           = [bool]$Context.Resume
        skippedCount      = [int]$Context.SkippedCount
        discoveredTotal   = [int]$Context.DiscoveredTotal
        discoveryComplete = [bool]$Context.DiscoveryComplete
        completedCount    = [int]$Context.CompletedCount
        fetchFailureCount = [int]$Context.FetchFailureCount
        parseFailureCount = [int]$Context.ParseFailureCount
        summaries         = @($Context.Summaries.ToArray())
        errors           = @($Context.Errors.ToArray())
        errorCount       = $Context.Errors.Count
        hardFailureCount = $Context.HardFailureCount
    }

    $manifestPath = Join-Path $Context.StagingDir "fetch-manifest.json"
    Write-Utf8NoBomLfFile -Path $manifestPath -Content ($manifest | ConvertTo-Json -Depth 8)
    return $manifestPath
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
