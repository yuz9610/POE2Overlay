#Requires -Version 7.0

. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")

function Get-Poe2DbUnicodeString([int[]]$CodePoints) {
    $builder = New-Object System.Text.StringBuilder
    foreach ($codePoint in $CodePoints) {
        [void]$builder.Append([char]$codePoint)
    }
    return $builder.ToString()
}

function Get-Poe2DbModifierTargetGroups {
    return @(
        (Get-Poe2DbUnicodeString @(0x55AE, 0x624B, 0x6B66, 0x5668)),
        (Get-Poe2DbUnicodeString @(0x96D9, 0x624B, 0x6B66, 0x5668)),
        (Get-Poe2DbUnicodeString @(0x98FE, 0x54C1)),
        (Get-Poe2DbUnicodeString @(0x624B, 0x5957)),
        (Get-Poe2DbUnicodeString @(0x978B, 0x5B50)),
        (Get-Poe2DbUnicodeString @(0x80F8, 0x7532)),
        (Get-Poe2DbUnicodeString @(0x982D, 0x90E8)),
        (Get-Poe2DbUnicodeString @(0x526F, 0x624B))
    )
}

function Convert-Poe2DbModDisplayText([string]$Text) {
    if ($null -eq $Text -or $Text -eq "") {
        return ""
    }

    $converted = foreach ($line in ($Text -split "`n")) {
        $trimmed = $line.Trim()
        if ($trimmed -match '^附加 (.+)傷害$') {
            "$($Matches[1])點傷"
        } elseif ($trimmed -match '^增加 (.+)傷害$') {
            "$($Matches[1])inc傷"
        } else {
            $line
        }
    }

    return ($converted -join "`n")
}

function Convert-Poe2DbModNameParts([string]$Html) {
    $code = ""
    $iconMatch = [regex]::Match($Html, '<img[^>]*\salt="([^"]*)"')
    if ($iconMatch.Success) {
        $code = [System.Net.WebUtility]::HtmlDecode($iconMatch.Groups[1].Value)
    }
    $text = Convert-Poe2dbHtmlText $Html
    $name = if ($code -ne "") { "$code$text" } else { $text }
    return [ordered]@{
        code = $code
        text = $text
        name = $name
    }
}

function Get-Poe2DbJsonArrayValues($Value) {
    if ($null -eq $Value) {
        return @()
    }
    if ($Value -is [System.Array]) {
        return @($Value)
    }
    return @($Value)
}

function Get-Poe2DbModTags($Mod) {
    $tags = New-Object System.Collections.Generic.List[string]
    foreach ($tagHtml in (Get-Poe2DbJsonArrayValues $Mod.mod_no)) {
        $tagText = Convert-Poe2dbHtmlText $tagHtml
        if ($tagText -ne "") {
            $tags.Add($tagText)
        }
    }
    return $tags
}

function Get-Poe2DbModifierSourceTypes([string]$Locale) {
    $prefix = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x524D, 0x7DB4)
    } else {
        "Prefix"
    }
    $suffix = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x5F8C, 0x7DB4)
    } else {
        "Suffix"
    }

    return @(
        @{ key = "normal"; tier_mode = "grouped"; has_level = $true; prefix = $prefix; suffix = $suffix },
        @{ key = "desecrated"; tier_mode = "fixed_t1"; has_level = $true; prefix = $prefix; suffix = $suffix },
        @{ key = "essence"; tier_mode = "grouped"; has_level = $true; prefix = $prefix; suffix = $suffix },
        @{ key = "perfect_essence"; tier_mode = "fixed_t1"; has_level = $true; prefix = $prefix; suffix = $suffix }
    )
}

function Parse-Poe2DbModifierIndexRows {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$Locale
    )

    $localePath = Get-Poe2DbLocalePath $Locale
    $rows = New-Object System.Collections.Generic.List[object]

    $itemListMatches = [regex]::Matches(
        $Html,
        '(?s)<div class="py-1 itemList"><ul><li><span class="disabled">(?<group>.*?)</span></li>(?<links>.*?)</ul></div>'
    )

    foreach ($itemListMatch in $itemListMatches) {
        $group = Convert-Poe2dbHtmlText $itemListMatch.Groups["group"].Value
        $linkMatches = [regex]::Matches(
            $itemListMatch.Groups["links"].Value,
            '(?s)<a\s+[^>]*href="(?<href>[^"]+#ModifiersCalc)"[^>]*>(?<name>.*?)</a>'
        )
        foreach ($linkMatch in $linkMatches) {
            $href = [System.Net.WebUtility]::HtmlDecode($linkMatch.Groups["href"].Value)
            $normalizedHref = $href -replace '^https?://[^/]+', ''
            $slug = ($normalizedHref -replace "^/$localePath/", "") -replace '#ModifiersCalc$', ''
            $rows.Add([PSCustomObject]@{
                group         = $group
                category      = Convert-Poe2dbHtmlText $linkMatch.Groups["name"].Value
                category_slug = $slug
                source        = Build-Poe2DbUrl -Locale $Locale -Slug $slug -Fragment "ModifiersCalc"
            })
        }
    }

    return $rows.ToArray()
}

function Get-Poe2DbModifierLocalePlan {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale
    )

    $smokeCategorySlugs = @("Claws")
    $indexRelativePath = "modifiers/index.$Locale.json"
    $indexUrl = Build-Poe2DbUrl -Locale $Locale -Slug "Modifiers"

    if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $indexRelativePath)) {
        $indexRows = @(
            (Get-Content -LiteralPath (Join-Path $Context.StagingDir $indexRelativePath) -Raw | ConvertFrom-Json).rows
        )
        $skipIndexWrite = $true
    } else {
        $html = Invoke-Poe2DbRequest -Context $Context -Url $indexUrl
        $indexRows = Parse-Poe2DbModifierIndexRows -Html $html -Locale $Locale
        $skipIndexWrite = $false
    }

    $targetCategories = if ($Context.SmokeTest) {
        @($indexRows | Where-Object { $smokeCategorySlugs -contains $_.category_slug })
    } else {
        @($indexRows)
    }

    return [ordered]@{
        locale           = $Locale
        indexUrl         = $indexUrl
        indexRelativePath = $indexRelativePath
        indexRows        = $indexRows
        skipIndexWrite   = $skipIndexWrite
        categories       = @($targetCategories)
    }
}

function Discover-Poe2DbModifiers {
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
            -Message "发现词缀分类（Modifiers 索引）"
        try {
            $plan = Get-Poe2DbModifierLocalePlan -Context $Context -Locale $locale
            $localePlans.Add($plan)
            $total += 1 + @($plan.categories).Count
        } catch {
            Add-Poe2DbFetchError `
                -Context $Context `
                -Domain "modifiers" `
                -Locale $locale `
                -SourceUrl (Build-Poe2DbUrl -Locale $locale -Slug "Modifiers") `
                -Message $_.Exception.Message `
                -ErrorKind fetch `
                -Hard
        }
    }

    $Context.Plans.modifiers = @($localePlans.ToArray())
    Add-Poe2DbDiscoveryCount -Context $Context -Count $total
}

function Read-Poe2DbModifierIndexRows {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale
    )

    $url = Build-Poe2DbUrl -Locale $Locale -Slug "Modifiers"
    $html = Invoke-Poe2DbRequest -Context $Context -Url $url
    $rows = Parse-Poe2DbModifierIndexRows -Html $html -Locale $Locale

    Write-Poe2DbStagingArtifact `
        -Context $Context `
        -Domain "modifiers" `
        -RelativePath "modifiers/index.$Locale.json" `
        -Locale $Locale `
        -SourceUrl $url `
        -SourceSlug "Modifiers" `
        -SourcePage "Modifiers" `
        -Rows $rows

    return $rows
}

function Read-Poe2DbModifierCategoryRows {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)]$Category
    )

    $sourceTypes = Get-Poe2DbModifierSourceTypes -Locale $Locale
    $url = Build-Poe2DbUrl -Locale $Locale -Slug $Category.category_slug
    $html = Invoke-Poe2DbRequest -Context $Context -Url $url
    $modsViewMatch = [regex]::Match($html, 'new ModsView\((?<json>\{.*?\})\);', 'Singleline')
    if (-not $modsViewMatch.Success) {
        throw "No ModsView data found for $($Category.category_slug)"
    }

    $data = $modsViewMatch.Groups["json"].Value | ConvertFrom-Json
    $rows = New-Object System.Collections.Generic.List[object]
    $seenRows = @{}

    foreach ($sourceType in $sourceTypes) {
        $mods = Get-Poe2DbJsonArrayValues $data.($sourceType.key)
        if ($mods.Count -eq 0) {
            continue
        }

        $groups = $mods | Group-Object {
            $familyKey = ((Get-Poe2DbJsonArrayValues $_.ModFamilyList) -join "|")
            "$($sourceType.key)|$($_.ModGenerationTypeID)|$familyKey"
        }

        foreach ($group in $groups) {
            $orderedMods = @($group.Group | Sort-Object @{ Expression = { [int]($_.Level) }; Ascending = $true }, Name)
            $tierCount = $orderedMods.Count

            for ($index = 0; $index -lt $orderedMods.Count; $index++) {
                $mod = $orderedMods[$index]
                $nameParts = Convert-Poe2DbModNameParts $mod.Name
                $families = Get-Poe2DbJsonArrayValues $mod.ModFamilyList
                $tags = Get-Poe2DbModTags $mod
                $generationTypeId = [string]$mod.ModGenerationTypeID
                $generationType = if ($generationTypeId -eq "1") { $sourceType.prefix } elseif ($generationTypeId -eq "2") { $sourceType.suffix } else { $generationTypeId }
                $level = if ($sourceType.has_level -and $null -ne $mod.Level -and [string]$mod.Level -ne "") { [int]$mod.Level } else { $null }
                $tierNumber = if ($sourceType.tier_mode -eq "grouped") { $tierCount - $index } elseif ($sourceType.tier_mode -eq "fixed_t1") { 1 } else { $null }
                $tier = if ($null -ne $tierNumber) { "T$tierNumber" } else { "" }

                $row = [ordered]@{
                    group               = $Category.group
                    category            = $Category.category
                    category_slug       = $Category.category_slug
                    source_type         = $sourceType.key
                    generation_type_id  = $generationTypeId
                    generation_type     = $generationType
                    tier                = $tier
                    tier_number         = $tierNumber
                    requirement_level   = $level
                    name                = $nameParts.name
                    name_text           = $nameParts.text
                    name_code           = $nameParts.code
                    mod_code            = $mod.Code
                    mod_text            = Convert-Poe2DbModDisplayText (Convert-Poe2dbHtmlText $mod.str)
                    tags                = ($tags -join ",")
                    mod_families        = ($families -join ",")
                    source              = "$(Build-Poe2DbUrl -Locale $Locale -Slug $Category.category_slug -Fragment 'ModifiersCalc')"
                }

                $dedupeKey = @(
                    $row.category_slug,
                    $row.source_type,
                    $row.generation_type,
                    $row.tier,
                    $row.name,
                    $row.requirement_level,
                    $row.mod_text,
                    $row.mod_families
                ) -join "|"

                if ($seenRows.ContainsKey($dedupeKey)) {
                    continue
                }
                $seenRows[$dedupeKey] = $true
                [void]$rows.Add([PSCustomObject]([hashtable]$row))
            }
        }
    }

    return $rows.ToArray()
}

function Invoke-Poe2DbFetchModifiers {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.modifiers) {
        Discover-Poe2DbModifiers -Context $Context
        $Context.DiscoveryComplete = $true
    }

    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "modifiers" -Message "抓取词缀资料"

    foreach ($plan in $Context.Plans.modifiers) {
        $locale = [string]$plan.locale
        try {
            if ($plan.skipIndexWrite) {
                $Context.SkippedCount++
                Update-Poe2DbFetchProgress -Context $Context
            } else {
                Write-Poe2DbStagingArtifact `
                    -Context $Context `
                    -Domain "modifiers" `
                    -RelativePath $plan.indexRelativePath `
                    -Locale $locale `
                    -SourceUrl $plan.indexUrl `
                    -SourceSlug "Modifiers" `
                    -SourcePage "Modifiers" `
                    -Rows @($plan.indexRows)

                Add-Poe2DbFetchSummary -Context $Context -Domain "modifiers-index" -Locale $locale -ArtifactCount 1 -RowCount @($plan.indexRows).Count
            }

            $artifactCount = 0
            $rowCount = 0
            foreach ($category in @($plan.categories)) {
                $relativePath = "modifiers/categories/$($category.category_slug).$locale.json"
                $url = Build-Poe2DbUrl -Locale $locale -Slug $category.category_slug -Fragment "ModifiersCalc"
                if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath)) {
                    $Context.SkippedCount++
                    Update-Poe2DbFetchProgress -Context $Context
                    $existing = Get-Content -LiteralPath (Join-Path $Context.StagingDir $relativePath) -Raw | ConvertFrom-Json
                    $artifactCount++
                    $rowCount += [int]$existing.meta.rowCount
                    continue
                }

                Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "modifiers" -Locale $locale -Message "Fetching $($category.category_slug)"
                try {
                    $rows = Read-Poe2DbModifierCategoryRows -Context $Context -Locale $locale -Category $category
                    if ($rows.Count -eq 0) {
                        Add-Poe2DbFetchError -Context $Context -Domain "modifiers" -Locale $locale -SourceUrl $url -Message "No modifier rows parsed for '$($category.category_slug)'" -ErrorKind parse -Hard
                        continue
                    }

                    Write-Poe2DbStagingArtifact `
                        -Context $Context `
                        -Domain "modifiers" `
                        -RelativePath $relativePath `
                        -Locale $locale `
                        -SourceUrl $url `
                        -SourceSlug $category.category_slug `
                        -Rows $rows

                    $artifactCount++
                    $rowCount += $rows.Count
                } catch {
                    Add-Poe2DbFetchError -Context $Context -Domain "modifiers" -Locale $locale -SourceUrl $url -Message $_.Exception.Message -ErrorKind fetch -Hard
                }
            }

            Add-Poe2DbFetchSummary -Context $Context -Domain "modifiers" -Locale $locale -ArtifactCount $artifactCount -RowCount $rowCount
        } catch {
            Add-Poe2DbFetchError -Context $Context -Domain "modifiers" -Locale $locale -SourceUrl $plan.indexUrl -Message $_.Exception.Message -ErrorKind fetch -Hard
        }
    }
}
