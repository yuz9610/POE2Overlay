#Requires -Version 7.0

. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")

$script:Poe2DbAreaSectionSlugs = @(
    "Act_1",
    "Act_2",
    "Act_3",
    "Act_4",
    "Interlude_Curse_of_Holten",
    "Interlude_The_Stolen_Barya",
    "Interlude_Doryanis_Contingency"
)

function Get-Poe2DbActSectionSlugs {
    param(
        [Parameter(Mandatory = $true)][string]$Html
    )

    $allowlist = [System.Collections.Generic.HashSet[string]]::new([string[]]$script:Poe2DbAreaSectionSlugs)
    $slugs = New-Object System.Collections.Generic.List[string]

    foreach ($pattern in @('href="(Act_\d+)"', 'href="(Interlude_[^"]+)"')) {
        foreach ($match in [regex]::Matches($Html, $pattern)) {
            $slug = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value)
            if ($allowlist.Contains($slug) -and -not $slugs.Contains($slug)) {
                [void]$slugs.Add($slug)
            }
        }
    }

    if ($slugs.Count -eq 0) {
        return @($script:Poe2DbAreaSectionSlugs)
    }

    return @($script:Poe2DbAreaSectionSlugs | Where-Object { $slugs.Contains($_) })
}

function Read-Poe2DbSectionAreaTable {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$LocalePath,
        [Parameter(Mandatory = $true)][string]$SectionSlug
    )

    $tableMatch = [regex]::Match(
        $Html,
        '(?s)<h5 class="card-header">\s*[^<]*Area\s*/\s*\d+[^<]*</h5>.*?<tbody[^>]*>(.*?)</tbody>'
    )
    if (-not $tableMatch.Success) {
        return @()
    }

    $tbody = $tableMatch.Groups[1].Value
    $linkPattern = '<a class="WorldAreas\s*"[^>]*href="/' + [regex]::Escape($LocalePath) + '/([^"#?]+)"[^>]*>(.*?)</a>'
    $rows = New-Object System.Collections.Generic.List[object]
    $seen = @{}

    foreach ($match in [regex]::Matches($tbody, $linkPattern)) {
        $slug = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value)
        if ($slug -eq "" -or $seen.ContainsKey($slug)) {
            continue
        }
        $seen[$slug] = $true
        $displayName = Convert-Poe2dbHtmlText $match.Groups[2].Value
        $rows.Add([ordered]@{
            slug           = $slug
            displayName    = $displayName
            sectionSlug    = $SectionSlug
            poe2dbSlug     = $slug
        })
    }

    return @($rows.ToArray())
}

function Read-Poe2DbAreaPageRow {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$Slug
    )

    $displayName = ""
    foreach ($pattern in @('(?s)<h1[^>]*>(.*?)</h1>', '(?s)<h4[^>]*>(.*?)</h4>')) {
        $titleMatch = [regex]::Match($Html, $pattern)
        if ($titleMatch.Success) {
            $displayName = Convert-Poe2dbHtmlText $titleMatch.Groups[1].Value
            if ($displayName -ne "") {
                break
            }
        }
    }

    $gameId = Get-Poe2DbPropertyText $Html "Id"
    if ($gameId -eq "") {
        $gameId = Get-Poe2DbPropertyText $Html "ID"
    }
    if ($gameId -eq "") {
        $idMatch = [regex]::Match($Html, 'Id:\s*(\S+)')
        if ($idMatch.Success) {
            $gameId = $idMatch.Groups[1].Value
        }
    }

    return [ordered]@{
        slug         = $Slug
        displayName  = $displayName
        poe2dbGameId = $gameId
        poe2dbSlug   = $Slug
    }
}

function Add-Poe2DbSectionMapSlugsFromArtifact {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [System.Collections.Generic.List[string]]$TargetList,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$SectionSlug
    )

    $sectionRelativePath = "areas/sections/$SectionSlug.$Locale.json"
    if (-not (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionRelativePath)) {
        return
    }

    $existing = (Get-Content -LiteralPath (Join-Path $Context.StagingDir $sectionRelativePath) -Raw | ConvertFrom-Json).rows
    foreach ($row in @($existing)) {
        Add-Poe2DbUniqueSlug -List $TargetList -Slug ([string]$row.slug)
    }
}

function Get-Poe2DbAreaDiscoverTotal {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)]$Plan
    )

    $sectionCount = @($Plan.targetSections).Count
    if ($Context.SmokeTest) {
        return 1 + $sectionCount + @($Plan.targetMapSlugs).Count
    }

    $mapSlugs = New-Poe2DbSlugList
    foreach ($sectionSlug in @($Plan.targetSections)) {
        Add-Poe2DbSectionMapSlugsFromArtifact `
            -Context $Context `
            -TargetList $mapSlugs `
            -Locale $Plan.locale `
            -SectionSlug $sectionSlug
    }

    $mapCount = if ($mapSlugs.Count -gt 0) { $mapSlugs.Count } else { $sectionCount * 12 }
    return 1 + $sectionCount + $mapCount
}

function Get-Poe2DbAreaLocalePlan {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale
    )

    $smokeSections = @("Act_1")
    $smokeMapSlugs = @("The_Riverbank")
    $localePath = Get-Poe2DbLocalePath $Locale
    $actUrl = Build-Poe2DbUrl -Locale $Locale -Slug "Act"
    $sectionIndexRelativePath = "areas/section-index.$Locale.json"
    $sectionSlugs = @()

    if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionIndexRelativePath)) {
        $sectionSlugs = @(
            (Get-Content -LiteralPath (Join-Path $Context.StagingDir $sectionIndexRelativePath) -Raw | ConvertFrom-Json).rows |
                ForEach-Object { $_.slug }
        )
        $actHtml = $null
    } else {
        $actHtml = Invoke-Poe2DbRequest -Context $Context -Url $actUrl
        $sectionSlugs = Get-Poe2DbActSectionSlugs -Html $actHtml
    }

    $targetSections = if ($Context.SmokeTest) {
        @($smokeSections)
    } else {
        @($sectionSlugs)
    }

    $targetMapSlugs = if ($Context.SmokeTest) {
        New-Poe2DbSlugList -Initial $smokeMapSlugs
    } else {
        New-Poe2DbSlugList
    }

    return [ordered]@{
        locale                   = $Locale
        actUrl                   = $actUrl
        sectionIndexRelativePath = $sectionIndexRelativePath
        actHtml                  = $actHtml
        sectionSlugs             = @($sectionSlugs)
        targetSections           = @($targetSections)
        targetMapSlugs           = $targetMapSlugs
    }
}

function Discover-Poe2DbAreas {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $localePlans = New-Object System.Collections.Generic.List[object]
    $total = 0

    foreach ($locale in $Context.Locales) {
        Update-Poe2DbFetchStatus `
            -Context $Context `
            -State "running" `
            -Phase "discover" `
            -Locale $locale `
            -Message "发现章节与区域（Act → section → map）"
        try {
            $plan = Get-Poe2DbAreaLocalePlan -Context $Context -Locale $locale
            $localePlans.Add($plan)
            $total += Get-Poe2DbAreaDiscoverTotal -Context $Context -Plan $plan
        } catch {
            Add-Poe2DbFetchError `
                -Context $Context `
                -Domain "areas" `
                -Locale $locale `
                -SourceUrl (Build-Poe2DbUrl -Locale $locale -Slug "Act") `
                -Message $_.Exception.Message `
                -ErrorKind fetch `
                -Hard
        }
    }

    $Context.Plans.areas = @($localePlans.ToArray())
    Add-Poe2DbDiscoveryCount -Context $Context -Count $total
}

function Invoke-Poe2DbFetchAreas {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.areas) {
        Discover-Poe2DbAreas -Context $Context
        $Context.DiscoveryComplete = $true
    }

    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Message "抓取区域资料"

    foreach ($plan in $Context.Plans.areas) {
        $locale = [string]$plan.locale
        $localePath = Get-Poe2DbLocalePath $locale
        $actUrl = [string]$plan.actUrl
        $sectionIndexRelativePath = [string]$plan.sectionIndexRelativePath
        $mapSlugsToFetch = New-Poe2DbSlugList

        if ($Context.SmokeTest) {
            foreach ($slug in @($plan.targetMapSlugs)) {
                Add-Poe2DbUniqueSlug -List $mapSlugsToFetch -Slug ([string]$slug)
            }
        }

        try {
            if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionIndexRelativePath)) {
                $Context.SkippedCount++
                Update-Poe2DbFetchProgress -Context $Context
            } elseif ($null -ne $plan.actHtml) {
                $sectionRows = @($plan.sectionSlugs | ForEach-Object {
                    [ordered]@{
                        slug       = $_
                        sourceSlug = $_
                    }
                })

                Write-Poe2DbStagingArtifact `
                    -Context $Context `
                    -Domain "areas" `
                    -RelativePath $sectionIndexRelativePath `
                    -Locale $locale `
                    -SourceUrl $actUrl `
                    -SourceSlug "Act" `
                    -SourcePage "Act" `
                    -Rows $sectionRows

                Add-Poe2DbFetchSummary -Context $Context -Domain "areas-section-index" -Locale $locale -ArtifactCount 1 -RowCount $sectionRows.Count
            }

            foreach ($sectionSlug in @($plan.targetSections)) {
                $sectionRelativePath = "areas/sections/$sectionSlug.$locale.json"
                if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionRelativePath)) {
                    $Context.SkippedCount++
                    Update-Poe2DbFetchProgress -Context $Context
                    if (-not $Context.SmokeTest) {
                        Add-Poe2DbSectionMapSlugsFromArtifact `
                            -Context $Context `
                            -TargetList $mapSlugsToFetch `
                            -Locale $locale `
                            -SectionSlug $sectionSlug
                    }
                    continue
                }

                $sectionUrl = Build-Poe2DbUrl -Locale $locale -Slug $sectionSlug
                Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Locale $locale -Message "Fetching section $sectionSlug"

                try {
                    $sectionHtml = Invoke-Poe2DbRequest -Context $Context -Url $sectionUrl
                    $sectionRows = Read-Poe2DbSectionAreaTable -Html $sectionHtml -LocalePath $localePath -SectionSlug $sectionSlug
                    if ($sectionRows.Count -eq 0) {
                        Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $locale -SourceUrl $sectionUrl -Message "Section page missing Area table for '$sectionSlug'" -ErrorKind parse -Hard
                        continue
                    }

                    Write-Poe2DbStagingArtifact `
                        -Context $Context `
                        -Domain "areas" `
                        -RelativePath $sectionRelativePath `
                        -Locale $locale `
                        -SourceUrl $sectionUrl `
                        -SourceSlug $sectionSlug `
                        -SourcePage $sectionSlug `
                        -Rows $sectionRows

                    if (-not $Context.SmokeTest) {
                        foreach ($row in $sectionRows) {
                            Add-Poe2DbUniqueSlug -List $mapSlugsToFetch -Slug ([string]$row.slug)
                        }
                    }

                    Add-Poe2DbFetchSummary -Context $Context -Domain "areas-sections" -Locale $locale -ArtifactCount 1 -RowCount $sectionRows.Count
                } catch {
                    Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $locale -SourceUrl $sectionUrl -Message $_.Exception.Message -ErrorKind fetch -Hard
                }
            }

            $pageRowCount = 0
            foreach ($slug in @($mapSlugsToFetch)) {
                $relativePath = "areas/pages/$slug.$locale.json"
                if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath)) {
                    $Context.SkippedCount++
                    $pageRowCount++
                    Update-Poe2DbFetchProgress -Context $Context
                    continue
                }

                $pageUrl = Build-Poe2DbUrl -Locale $locale -Slug $slug
                Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Locale $locale -Message "Fetching map $slug"

                try {
                    $pageHtml = Invoke-Poe2DbRequest -Context $Context -Url $pageUrl
                    $row = Read-Poe2DbAreaPageRow -Html $pageHtml -Slug $slug
                    if ($row.displayName -eq "") {
                        Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $locale -SourceUrl $pageUrl -Message "Area page missing display name for slug '$slug'" -ErrorKind parse -Hard
                        continue
                    }

                    Write-Poe2DbStagingArtifact `
                        -Context $Context `
                        -Domain "areas" `
                        -RelativePath $relativePath `
                        -Locale $locale `
                        -SourceUrl $pageUrl `
                        -SourceSlug $slug `
                        -Rows @($row)

                    $pageRowCount++
                } catch {
                    Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $locale -SourceUrl $pageUrl -Message $_.Exception.Message -ErrorKind fetch -Hard
                }
            }

            Add-Poe2DbFetchSummary -Context $Context -Domain "areas-pages" -Locale $locale -ArtifactCount $pageRowCount -RowCount $pageRowCount
        } catch {
            Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $locale -SourceUrl $actUrl -Message $_.Exception.Message -ErrorKind fetch -Hard
        }
    }
}
