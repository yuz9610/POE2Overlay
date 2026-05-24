#Requires -Version 7.0

. (Join-Path $PSScriptRoot "Poe2DbCommon.ps1")

function Get-Poe2DbUnicodeString([int[]]$CodePoints) {
    $builder = New-Object System.Text.StringBuilder
    foreach ($codePoint in $CodePoints) {
        [void]$builder.Append([char]$codePoint)
    }
    return $builder.ToString()
}

function Get-Poe2DbItemBaseCategories {
    $oneHand = Get-Poe2DbUnicodeString @(0x55AE, 0x624B, 0x6B66, 0x5668)
    $twoHand = Get-Poe2DbUnicodeString @(0x96D9, 0x624B, 0x6B66, 0x5668)
    $offHand = Get-Poe2DbUnicodeString @(0x526F, 0x624B)
    $armour = Get-Poe2DbUnicodeString @(0x8B77, 0x7532)

    return @(
        [PSCustomObject]@{ group = $oneHand; slug = "Claws" },
        [PSCustomObject]@{ group = $oneHand; slug = "Daggers" },
        [PSCustomObject]@{ group = $oneHand; slug = "Wands" },
        [PSCustomObject]@{ group = $oneHand; slug = "One_Hand_Swords" },
        [PSCustomObject]@{ group = $oneHand; slug = "One_Hand_Axes" },
        [PSCustomObject]@{ group = $oneHand; slug = "One_Hand_Maces" },
        [PSCustomObject]@{ group = $oneHand; slug = "Sceptres" },
        [PSCustomObject]@{ group = $oneHand; slug = "Spears" },
        [PSCustomObject]@{ group = $oneHand; slug = "Flails" },
        [PSCustomObject]@{ group = $twoHand; slug = "Bows" },
        [PSCustomObject]@{ group = $twoHand; slug = "Staves" },
        [PSCustomObject]@{ group = $twoHand; slug = "Two_Hand_Swords" },
        [PSCustomObject]@{ group = $twoHand; slug = "Two_Hand_Axes" },
        [PSCustomObject]@{ group = $twoHand; slug = "Two_Hand_Maces" },
        [PSCustomObject]@{ group = $twoHand; slug = "Quarterstaves" },
        [PSCustomObject]@{ group = $twoHand; slug = "Crossbows" },
        [PSCustomObject]@{ group = $twoHand; slug = "Traps" },
        [PSCustomObject]@{ group = $twoHand; slug = "Talismans" },
        [PSCustomObject]@{ group = $offHand; slug = "Quivers" },
        [PSCustomObject]@{ group = $offHand; slug = "Shields" },
        [PSCustomObject]@{ group = $offHand; slug = "Bucklers" },
        [PSCustomObject]@{ group = $offHand; slug = "Foci" },
        [PSCustomObject]@{ group = $armour; slug = "Gloves" },
        [PSCustomObject]@{ group = $armour; slug = "Boots" },
        [PSCustomObject]@{ group = $armour; slug = "Body_Armours" },
        [PSCustomObject]@{ group = $armour; slug = "Helmets" }
    )
}

function Get-Poe2DbRequirementValue([string]$Text, [string]$Attribute) {
    $match = [regex]::Match($Text, "(\d+)\s*$([regex]::Escape($Attribute))")
    if ($match.Success) {
        return [int]$match.Groups[1].Value
    }
    return 0
}

function Read-Poe2DbItemBaseCategoryRows {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)]$Category
    )

    $levelLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x7B49, 0x7D1A)
    } else {
        "Level"
    }
    $strengthLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x529B, 0x91CF)
    } else {
        "Strength"
    }
    $dexterityLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x654F, 0x6377)
    } else {
        "Dexterity"
    }
    $intelligenceLabel = if ($Locale -eq "zh-TW" -or $Locale -eq "zh-CN") {
        Get-Poe2DbUnicodeString @(0x667A, 0x6167)
    } else {
        "Intelligence"
    }

    $url = Build-Poe2DbUrl -Locale $Locale -Slug $Category.slug
    $html = Invoke-Poe2DbRequest -Context $Context -Url $url
    $rows = New-Object System.Collections.Generic.List[object]
    $requirementsPattern = "(?s)<div class=""requirements"">(.*?)</div>"
    $blocks = [regex]::Split($html, '<div class="col"><div class="d-flex border-top rounded">')

    foreach ($block in $blocks) {
        $nameMatch = [regex]::Match($block, '(?s)<a class="whiteitem[^"]*"[^>]*href="([^"]+)"[^>]*>([^<]+)</a>')
        if (-not $nameMatch.Success) {
            continue
        }

        $requirementLevel = 0
        $requirementStrength = 0
        $requirementDexterity = 0
        $requirementIntelligence = 0
        $requirementsMatch = [regex]::Match($block, $requirementsPattern)
        if ($requirementsMatch.Success) {
            $requirementsText = Convert-Poe2dbHtmlText $requirementsMatch.Groups[1].Value
            $levelMatch = [regex]::Match($requirementsText, "$levelLabel\s*(\d+)")
            if ($levelMatch.Success) {
                $requirementLevel = [int]$levelMatch.Groups[1].Value
            }
            $requirementStrength = Get-Poe2DbRequirementValue $requirementsText $strengthLabel
            $requirementDexterity = Get-Poe2DbRequirementValue $requirementsText $dexterityLabel
            $requirementIntelligence = Get-Poe2DbRequirementValue $requirementsText $intelligenceLabel
        }

        $itemSlug = [System.Net.WebUtility]::HtmlDecode($nameMatch.Groups[1].Value)
        [void]$rows.Add([PSCustomObject]@{
            group                       = $Category.group
            category_slug               = $Category.slug
            name                        = Convert-Poe2dbHtmlText $nameMatch.Groups[2].Value
            requirement_level           = $requirementLevel
            requirement_strength        = $requirementStrength
            requirement_dexterity       = $requirementDexterity
            requirement_intelligence    = $requirementIntelligence
            item_slug                   = $itemSlug
            poe2dbItemSlug              = $itemSlug
            poe2dbCategorySlug          = $Category.slug
            source                      = $url
        })
    }

    return $rows.ToArray()
}

function Discover-Poe2DbItemBases {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $categories = Get-Poe2DbItemBaseCategories
    $smokeCategorySlugs = @("Claws")
    $localePlans = New-Object System.Collections.Generic.List[object]
    $total = 0

    foreach ($locale in $Context.Locales) {
        $targetCategories = if ($Context.SmokeTest) {
            @($categories | Where-Object { $smokeCategorySlugs -contains $_.slug })
        } else {
            @($categories)
        }
        $localePlans.Add([ordered]@{
            locale     = $locale
            categories = @($targetCategories)
        })
        $total += $targetCategories.Count
    }

    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "discover" `
        -Message "发现物品基底清单（内置分类表）"
    $Context.Plans["item-bases"] = @($localePlans.ToArray())
    Add-Poe2DbDiscoveryCount -Context $Context -Count $total
}

function Invoke-Poe2DbFetchItemBases {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans["item-bases"]) {
        Discover-Poe2DbItemBases -Context $Context
        $Context.DiscoveryComplete = $true
    }

    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "item-bases" -Message "抓取物品基底"

    foreach ($plan in $Context.Plans["item-bases"]) {
        $locale = [string]$plan.locale
        $artifactCount = 0
        $rowCount = 0

        foreach ($category in @($plan.categories)) {
            $relativePath = "item-bases/categories/$($category.slug).$locale.json"
            $url = Build-Poe2DbUrl -Locale $locale -Slug $category.slug
            if ($Context.Resume -and (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath)) {
                $Context.SkippedCount++
                Update-Poe2DbFetchProgress -Context $Context
                $existing = Get-Content -LiteralPath (Join-Path $Context.StagingDir $relativePath) -Raw | ConvertFrom-Json
                $artifactCount++
                $rowCount += [int]$existing.meta.rowCount
                continue
            }

            Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "item-bases" -Locale $locale -Message "Fetching $($category.slug)"
            try {
                $rows = Read-Poe2DbItemBaseCategoryRows -Context $Context -Locale $locale -Category $category
                if ($rows.Count -eq 0) {
                    Add-Poe2DbFetchError -Context $Context -Domain "item-bases" -Locale $locale -SourceUrl $url -Message "No item rows parsed for category '$($category.slug)'" -ErrorKind parse -Hard
                    continue
                }

                Write-Poe2DbStagingArtifact `
                    -Context $Context `
                    -Domain "item-bases" `
                    -RelativePath $relativePath `
                    -Locale $locale `
                    -SourceUrl $url `
                    -SourceSlug $category.slug `
                    -Rows $rows

                $artifactCount++
                $rowCount += $rows.Count
            } catch {
                Add-Poe2DbFetchError -Context $Context -Domain "item-bases" -Locale $locale -SourceUrl $url -Message $_.Exception.Message -ErrorKind fetch -Hard
            }
        }

        Add-Poe2DbFetchSummary -Context $Context -Domain "item-bases" -Locale $locale -ArtifactCount $artifactCount -RowCount $rowCount
    }
}
