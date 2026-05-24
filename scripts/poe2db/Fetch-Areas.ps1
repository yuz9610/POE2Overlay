#Requires -Version 7.0

. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")

function Get-Poe2DbActAreaSlugs {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$LocalePath
    )

    $slugs = New-Object System.Collections.Generic.HashSet[string]
    $pattern = "href=""/$([regex]::Escape($LocalePath))/([^""#?]+)"""
    foreach ($match in [regex]::Matches($Html, $pattern)) {
        $slug = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value)
        if ($slug -in @("Act", "Modifiers", "Skill_Gems", "Support_Gems", "Spirit_Gems", "Lineage_Supports")) {
            continue
        }
        if ($slug -match '/') {
            continue
        }
        [void]$slugs.Add($slug)
    }
    return @($slugs)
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
        slug           = $Slug
        displayName    = $displayName
        poe2dbGameId   = $gameId
        poe2dbSlug     = $Slug
    }
}

function Get-Poe2DbAreaLocalePlan {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale
    )

    $smokeSlugs = @("The_Riverbank")
    $localePath = Get-Poe2DbLocalePath $Locale
    $actUrl = Build-Poe2DbUrl -Locale $Locale -Slug "Act"
    $actRelativePath = "areas/act-index.$Locale.json"
    $discoveredSlugs = @()

    if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $actRelativePath)) {
        $discoveredSlugs = @(
            (Get-Content -LiteralPath (Join-Path $Context.StagingDir $actRelativePath) -Raw | ConvertFrom-Json).rows | ForEach-Object { $_.slug }
        )
        $actHtml = $null
    } else {
        $actHtml = Invoke-Poe2DbRequest -Context $Context -Url $actUrl
        $discoveredSlugs = Get-Poe2DbActAreaSlugs -Html $actHtml -LocalePath $localePath
    }

    $targetSlugs = if ($Context.SmokeTest) {
        @($smokeSlugs)
    } else {
        @($discoveredSlugs)
    }

    return [ordered]@{
        locale          = $Locale
        actUrl          = $actUrl
        actRelativePath = $actRelativePath
        actHtml         = $actHtml
        discoveredSlugs = @($discoveredSlugs)
        targetSlugs     = @($targetSlugs)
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
            -Message "发现区域链接（Act 索引）"
        try {
            $plan = Get-Poe2DbAreaLocalePlan -Context $Context -Locale $locale
            $localePlans.Add($plan)
            $total += 1 + $plan.targetSlugs.Count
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
        $actUrl = [string]$plan.actUrl
        $actRelativePath = [string]$plan.actRelativePath

        try {
            if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $actRelativePath)) {
                $Context.SkippedCount++
                Update-Poe2DbFetchProgress -Context $Context
            } elseif ($null -ne $plan.actHtml) {
                $actRows = @($plan.discoveredSlugs | ForEach-Object {
                    [ordered]@{
                        slug       = $_
                        sourceSlug = $_
                    }
                })

                Write-Poe2DbStagingArtifact `
                    -Context $Context `
                    -Domain "areas" `
                    -RelativePath $actRelativePath `
                    -Locale $locale `
                    -SourceUrl $actUrl `
                    -SourceSlug "Act" `
                    -SourcePage "Act" `
                    -Rows $actRows

                Add-Poe2DbFetchSummary -Context $Context -Domain "areas" -Locale $locale -ArtifactCount 1 -RowCount $actRows.Count
            }

            $pageRowCount = 0
            foreach ($slug in @($plan.targetSlugs)) {
                $relativePath = "areas/pages/$slug.$locale.json"
                if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath)) {
                    $Context.SkippedCount++
                    $pageRowCount++
                    Update-Poe2DbFetchProgress -Context $Context
                    continue
                }

                $pageUrl = Build-Poe2DbUrl -Locale $locale -Slug $slug
                Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Locale $locale -Message "Fetching $slug"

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
