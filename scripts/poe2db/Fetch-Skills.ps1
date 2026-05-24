#Requires -Version 7.0

. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")

function Get-Poe2DbNumberBefore([string]$Text, [string]$Token) {
    $match = [regex]::Match($Text, "(\d+)\s*$([regex]::Escape($Token))")
    if ($match.Success) {
        return [int]$match.Groups[1].Value
    }
    return 0
}

function Get-Poe2DbGemPropertyText {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$Label
    )
    return Get-Poe2DbPropertyText -Html $Html -Label $Label
}

function Read-Poe2DbGemPageRow {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$Slug,
        [string]$GemClass = "skill_gem_skill",
        [string]$SourcePage = $Slug
    )

    $strengthLabel = "Strength"
    $dexterityLabel = "Dexterity"
    $intelligenceLabel = "Intelligence"
    if ($Locale -eq "zh-TW") {
        $strengthLabel = [string][char]0x529B + [char]0x91CF
        $dexterityLabel = [string][char]0x654F + [char]0x6377
        $intelligenceLabel = [string][char]0x667A + [char]0x6167
    } elseif ($Locale -eq "zh-CN") {
        $strengthLabel = [string][char]0x529B + [char]0x91CF
        $dexterityLabel = [string][char]0x654F + [char]0x6377
        $intelligenceLabel = [string][char]0x667A + [char]0x6167
    }

    $reservationLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        [string][char]0x4FDD + [char]0x7559
    } else {
        "Reservation"
    }

    $spiritLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        [string][char]0x7CBE + [char]0x9B42
    } else {
        "Spirit"
    }

    $url = Build-Poe2DbUrl -Locale $Locale -Slug $Slug
    $html = Invoke-Poe2DbRequest -Context $Context -Url $url

    $displayName = ""
    foreach ($pattern in @('(?s)<h1[^>]*>(.*?)</h1>', '(?s)<h4[^>]*>(.*?)</h4>')) {
        $titleMatch = [regex]::Match($html, $pattern)
        if ($titleMatch.Success) {
            $displayName = Convert-Poe2dbHtmlText $titleMatch.Groups[1].Value
            if ($displayName -ne "") {
                break
            }
        }
    }

    if ($displayName -eq "") {
        $titleMatch = [regex]::Match($html, '(?s)<title>(.*?)</title>')
        if ($titleMatch.Success) {
            $displayName = ($titleMatch.Groups[1].Value -split '\s-\s')[0].Trim()
        }
    }

    $baseType = Get-Poe2DbGemPropertyText -Html $html -Label "BaseType"
    if ($baseType -eq "") {
        $baseType = Get-Poe2DbGemPropertyText -Html $html -Label "Base Type"
    }
    $gemId = Get-Poe2DbGemPropertyText -Html $html -Label "Id"
    if ($gemId -eq "") {
        $gemId = Get-Poe2DbGemPropertyText -Html $html -Label "ID"
    }

    $supportReqMatch = [regex]::Match($html, '(?s)<div class="requirements"><a href="Support_Gem_Requirements".*?</a>\s*.\s*(.*?)</div>')
    $supportReqText = if ($supportReqMatch.Success) { Convert-Poe2dbHtmlText $supportReqMatch.Groups[1].Value } else { "" }
    $reservationText = Get-Poe2DbGemPropertyText -Html $html -Label $reservationLabel

    return [ordered]@{
        gem_class                     = $GemClass
        source_page                   = $SourcePage
        slug                          = $Slug
        name                          = $displayName
        source_url                    = $url
        poe2dbSlug                    = $Slug
        poe2dbGemId                   = $gemId
        poe2dbBaseType                = $baseType
        support_requirement_text      = $supportReqText
        support_required_strength     = Get-Poe2DbNumberBefore $supportReqText $strengthLabel
        support_required_dexterity    = Get-Poe2DbNumberBefore $supportReqText $dexterityLabel
        support_required_intelligence = Get-Poe2DbNumberBefore $supportReqText $intelligenceLabel
        reservation_text              = $reservationText
        reservation_spirit            = Get-Poe2DbNumberBefore $reservationText $spiritLabel
    }
}

function Parse-Poe2DbGemIndexRows {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$Page,
        [Parameter(Mandatory = $true)][string]$GemClass
    )

    $localePath = Get-Poe2DbLocalePath $Locale
    $rows = New-Object System.Collections.Generic.List[object]
    $matches = [regex]::Matches($Html, '(?s)<tr data-tags=.*?(?=<tr data-tags=|</tbody>)')

    foreach ($rowMatch in $matches) {
        $link = [regex]::Match($rowMatch.Value, "href=""/$([regex]::Escape($localePath))/([^""]+)""[^>]*>([^<]+)</a>")
        if (-not $link.Success) {
            continue
        }
        $slug = [System.Net.WebUtility]::HtmlDecode($link.Groups[1].Value)
        $name = [System.Net.WebUtility]::HtmlDecode($link.Groups[2].Value)
        $rows.Add([ordered]@{
            gem_class   = $GemClass
            source_page = $Page
            slug        = $slug
            name        = $name
            source_url  = Build-Poe2DbUrl -Locale $Locale -Slug $slug
        })
    }

    return @($rows)
}

function Get-Poe2DbSkillIndexPlan {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)]$IndexPage
    )

    $indexRelativePath = "skills/indexes/$($IndexPage.page).$Locale.json"
    $indexUrl = Build-Poe2DbUrl -Locale $Locale -Slug $IndexPage.page

    if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $indexRelativePath)) {
        $indexRows = @(
            (Get-Content -LiteralPath (Join-Path $Context.StagingDir $indexRelativePath) -Raw | ConvertFrom-Json).rows
        )
        return [ordered]@{
            page            = $IndexPage.page
            gemClass        = $IndexPage.class
            indexUrl        = $indexUrl
            indexRelativePath = $indexRelativePath
            indexRows       = $indexRows
            skipWrite       = $true
        }
    }

    $html = Invoke-Poe2DbRequest -Context $Context -Url $indexUrl
    $indexRows = Parse-Poe2DbGemIndexRows -Html $html -Locale $Locale -Page $IndexPage.page -GemClass $IndexPage.class
    return [ordered]@{
        page              = $IndexPage.page
        gemClass            = $IndexPage.class
        indexUrl            = $indexUrl
        indexRelativePath   = $indexRelativePath
        indexRows           = $indexRows
        skipWrite           = $false
    }
}

function Discover-Poe2DbSkills {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $smokeSlugs = @("Boneshatter")
    $indexPages = @(
        @{ page = "Skill_Gems"; class = "skill_gem_skill" },
        @{ page = "Support_Gems"; class = "support_gem_skill" },
        @{ page = "Spirit_Gems"; class = "spirit_gem_skill" },
        @{ page = "Lineage_Supports"; class = "lineage_support_gem_skill" }
    )

    $localePlans = New-Object System.Collections.Generic.List[object]
    $total = 0

    foreach ($locale in $Context.Locales) {
        Update-Poe2DbFetchStatus `
            -Context $Context `
            -State "running" `
            -Phase "discover" `
            -Locale $locale `
            -Message "发现技能链接"
        $slugsToFetch = New-Object System.Collections.Generic.HashSet[string]
        $indexPlans = New-Object System.Collections.Generic.List[object]

        if ($Context.SmokeTest) {
            foreach ($slug in $smokeSlugs) {
                [void]$slugsToFetch.Add($slug)
            }
            $total += $smokeSlugs.Count
        } else {
            foreach ($indexPage in $indexPages) {
                try {
                    $indexPlan = Get-Poe2DbSkillIndexPlan -Context $Context -Locale $locale -IndexPage $indexPage
                    $indexPlans.Add($indexPlan)
                    $total += 1
                    foreach ($row in @($indexPlan.indexRows)) {
                        [void]$slugsToFetch.Add([string]$row.slug)
                    }
                } catch {
                    Add-Poe2DbFetchError `
                        -Context $Context `
                        -Domain "skills" `
                        -Locale $locale `
                        -SourceUrl (Build-Poe2DbUrl -Locale $locale -Slug $indexPage.page) `
                        -Message $_.Exception.Message `
                        -ErrorKind fetch `
                        -Hard
                }
            }
            $total += $slugsToFetch.Count
        }

        $localePlans.Add([ordered]@{
            locale     = $locale
            indexPlans = @($indexPlans.ToArray())
            slugs      = @($slugsToFetch)
        })
    }

    $Context.Plans.skills = @($localePlans.ToArray())
    Add-Poe2DbDiscoveryCount -Context $Context -Count $total
}

function Invoke-Poe2DbFetchSkills {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.skills) {
        Discover-Poe2DbSkills -Context $Context
        $Context.DiscoveryComplete = $true
    }

    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "skills" -Message "抓取技能资料"

    foreach ($plan in $Context.Plans.skills) {
        $locale = [string]$plan.locale

        if (-not $Context.SmokeTest) {
            foreach ($indexPlan in @($plan.indexPlans)) {
                if ($indexPlan.skipWrite) {
                    $Context.SkippedCount++
                    Update-Poe2DbFetchProgress -Context $Context
                    continue
                }

                try {
                    Write-Poe2DbStagingArtifact `
                        -Context $Context `
                        -Domain "skills" `
                        -RelativePath $indexPlan.indexRelativePath `
                        -Locale $locale `
                        -SourceUrl $indexPlan.indexUrl `
                        -SourceSlug $indexPlan.page `
                        -SourcePage $indexPlan.page `
                        -Rows @($indexPlan.indexRows)

                    Add-Poe2DbFetchSummary `
                        -Context $Context `
                        -Domain "skills-index" `
                        -Locale $locale `
                        -ArtifactCount 1 `
                        -RowCount @($indexPlan.indexRows).Count
                } catch {
                    Add-Poe2DbFetchError `
                        -Context $Context `
                        -Domain "skills" `
                        -Locale $locale `
                        -SourceUrl $indexPlan.indexUrl `
                        -Message $_.Exception.Message `
                        -ErrorKind fetch `
                        -Hard
                }
            }
        }

        $fetchedCount = 0
        foreach ($slug in @($plan.slugs)) {
            $relativePath = "skills/pages/$slug.$locale.json"
            if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath)) {
                $Context.SkippedCount++
                Update-Poe2DbFetchProgress -Context $Context
                $fetchedCount++
                continue
            }

            Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "skills" -Locale $locale -Message "Fetching $slug"
            $pageUrl = Build-Poe2DbUrl -Locale $locale -Slug $slug
            try {
                $row = Read-Poe2DbGemPageRow -Context $Context -Locale $locale -Slug $slug
                if ($row.name -eq "") {
                    Add-Poe2DbFetchError -Context $Context -Domain "skills" -Locale $locale -SourceUrl $pageUrl -Message "Skill page missing display name for slug '$slug'" -ErrorKind parse -Hard
                    continue
                }

                Write-Poe2DbStagingArtifact `
                    -Context $Context `
                    -Domain "skills" `
                    -RelativePath $relativePath `
                    -Locale $locale `
                    -SourceUrl $pageUrl `
                    -SourceSlug $slug `
                    -Rows @($row)

                $fetchedCount++
            } catch {
                Add-Poe2DbFetchError -Context $Context -Domain "skills" -Locale $locale -SourceUrl $pageUrl -Message $_.Exception.Message -ErrorKind fetch -Hard
            }
        }

        Add-Poe2DbFetchSummary -Context $Context -Domain "skills-pages" -Locale $locale -ArtifactCount $fetchedCount -RowCount $fetchedCount
    }
}
