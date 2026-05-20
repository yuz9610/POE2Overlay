#Requires -Version 7.0

param(
    [string]$OutputJson = "data/poe2_modifiers_tw.json",
    [string]$OutputCsv = "data/poe2_modifiers_tw.csv"
)

. (Join-Path $PSScriptRoot '_InitializeUtf8Console.ps1')

$ErrorActionPreference = "Stop"

function U([int[]]$CodePoints) {
    $builder = New-Object System.Text.StringBuilder
    foreach ($codePoint in $CodePoints) {
        [void]$builder.Append([char]$codePoint)
    }
    return $builder.ToString()
}

function Convert-HtmlText([string]$Text) {
    if ($null -eq $Text) {
        return ""
    }
    $withBreaks = $Text -replace '(?i)<br\s*/?>', "`n"
    return [System.Net.WebUtility]::HtmlDecode(($withBreaks -replace "<[^>]+>", "")).Trim()
}

function Convert-ModDisplayText([string]$Text) {
    if ($null -eq $Text -or $Text -eq "") {
        return ""
    }

    $converted = foreach ($line in ($Text -split "`n")) {
        $trimmed = $line.Trim()
        if ($trimmed -match '^附加 (.+)傷害$') {
            "$($Matches[1])點傷"
        }
        elseif ($trimmed -match '^增加 (.+)傷害$') {
            "$($Matches[1])inc傷"
        }
        else {
            $line
        }
    }

    return ($converted -join "`n")
}

function Convert-NameParts([string]$Html) {
    $code = ""
    $iconMatch = [regex]::Match($Html, '<img[^>]*\salt="([^"]*)"')
    if ($iconMatch.Success) {
        $code = [System.Net.WebUtility]::HtmlDecode($iconMatch.Groups[1].Value)
    }
    $text = Convert-HtmlText $Html
    $name = $text
    if ($code -ne "") {
        $name = "$code$text"
    }
    return [ordered]@{
        code = $code
        text = $text
        name = $name
    }
}

function Get-ArrayValues($Value) {
    if ($null -eq $Value) {
        return @()
    }
    if ($Value -is [System.Array]) {
        return @($Value)
    }
    return @($Value)
}

function Get-ModTags($Mod) {
    $tags = New-Object System.Collections.Generic.List[string]
    foreach ($tagHtml in (Get-ArrayValues $Mod.mod_no)) {
        $tagText = Convert-HtmlText $tagHtml
        if ($tagText -ne "") {
            $tags.Add($tagText)
        }
    }
    return $tags
}

$targetGroups = @(
    (U @(0x55AE,0x624B,0x6B66,0x5668)), # one-handed weapons
    (U @(0x96D9,0x624B,0x6B66,0x5668)), # two-handed weapons
    (U @(0x98FE,0x54C1)),                # accessories
    (U @(0x624B,0x5957)),                # gloves
    (U @(0x978B,0x5B50)),                # boots
    (U @(0x80F8,0x7532)),                # body armour
    (U @(0x982D,0x90E8)),                # helmets
    (U @(0x526F,0x624B))                 # off-hand
)

$sourceTypes = @(
    @{ key = "normal"; title = U @(0x57FA,0x790E); tier_mode = "grouped"; has_level = $true },
    @{ key = "desecrated"; title = U @(0x893B,0x7006,0x8A5E,0x7DB4); tier_mode = "fixed_t1"; has_level = $true },
    @{ key = "essence"; title = U @(0x7CBE,0x9AD3); tier_mode = "grouped"; has_level = $true },
    @{ key = "perfect_essence"; title = "Perfect $(U @(0x7CBE,0x9AD3))"; tier_mode = "fixed_t1"; has_level = $true }
)

$prefix = U @(0x524D,0x7DB4)
$suffix = U @(0x5F8C,0x7DB4)

$modifiersUrl = "https://poe2db.tw/tw/Modifiers"
$modifiersHtml = (Invoke-WebRequest -Uri $modifiersUrl -UseBasicParsing).Content
$categoryLinks = New-Object System.Collections.Generic.List[object]

$itemListMatches = [regex]::Matches(
    $modifiersHtml,
    '(?s)<div class="py-1 itemList"><ul><li><span class="disabled">(?<group>.*?)</span></li>(?<links>.*?)</ul></div>'
)

foreach ($itemListMatch in $itemListMatches) {
    $group = Convert-HtmlText $itemListMatch.Groups["group"].Value
    if ($targetGroups -notcontains $group) {
        continue
    }

    $linkMatches = [regex]::Matches(
        $itemListMatch.Groups["links"].Value,
        '(?s)<a\s+[^>]*href="(?<href>[^"]+#ModifiersCalc)"[^>]*>(?<name>.*?)</a>'
    )
    foreach ($linkMatch in $linkMatches) {
        $href = [System.Net.WebUtility]::HtmlDecode($linkMatch.Groups["href"].Value)
        $categoryName = Convert-HtmlText $linkMatch.Groups["name"].Value
        $slug = ($href -replace '^/tw/', '') -replace '#ModifiersCalc$', ''
        $categoryLinks.Add([ordered]@{
            group = $group
            category = $categoryName
            slug = $slug
            url = "https://poe2db.tw/tw/$slug"
        })
    }
}

$rows = New-Object System.Collections.Generic.List[object]
$seenRows = @{}

foreach ($category in $categoryLinks) {
    Write-Host "Fetching $($category.group) / $($category.category) <$($category.url)#ModifiersCalc>"
    $html = (Invoke-WebRequest -Uri $category.url -UseBasicParsing).Content
    $modsViewMatch = [regex]::Match($html, 'new ModsView\((?<json>\{.*?\})\);', 'Singleline')
    if (-not $modsViewMatch.Success) {
        Write-Warning "No ModsView data found for $($category.slug)"
        continue
    }

    $data = $modsViewMatch.Groups["json"].Value | ConvertFrom-Json

    foreach ($sourceType in $sourceTypes) {
        $mods = Get-ArrayValues $data.($sourceType.key)
        if ($mods.Count -eq 0) {
            continue
        }

        $groups = $mods | Group-Object {
            $familyKey = ((Get-ArrayValues $_.ModFamilyList) -join "|")
            "$($sourceType.key)|$($_.ModGenerationTypeID)|$familyKey"
        }

        foreach ($group in $groups) {
            $orderedMods = @($group.Group | Sort-Object @{ Expression = { [int]($_.Level) }; Ascending = $true }, Name)
            $tierCount = $orderedMods.Count

            for ($index = 0; $index -lt $orderedMods.Count; $index++) {
                $mod = $orderedMods[$index]
                $nameParts = Convert-NameParts $mod.Name
                $families = Get-ArrayValues $mod.ModFamilyList
                $tags = Get-ModTags $mod
                $generationTypeId = [string]$mod.ModGenerationTypeID
                $generationType = if ($generationTypeId -eq "1") { $prefix } elseif ($generationTypeId -eq "2") { $suffix } else { $generationTypeId }
                $level = if ($sourceType.has_level -and $null -ne $mod.Level -and [string]$mod.Level -ne "") { [int]$mod.Level } else { $null }
                $tierNumber = $null
                if ($sourceType.tier_mode -eq "grouped") {
                    $tierNumber = $tierCount - $index
                } elseif ($sourceType.tier_mode -eq "fixed_t1") {
                    $tierNumber = 1
                }
                $tier = if ($null -ne $tierNumber) { "T$tierNumber" } else { "" }
                $fossilTags = Get-ArrayValues $mod.fossil_no
                $addsNo = Get-ArrayValues $mod.adds_no
                $spawnNo = Get-ArrayValues $mod.spawn_no
                $modFossilItems = Get-ArrayValues $mod.mod_fossil_item

                $row = [ordered]@{
                    group = $category.group
                    category = $category.category
                    category_slug = $category.slug
                    source_type = $sourceType.key
                    source_title = $sourceType.title
                    generation_type_id = $generationTypeId
                    generation_type = $generationType
                    tier = $tier
                    tier_number = $tierNumber
                    requirement_level = $level
                    name = $nameParts.name
                    name_text = $nameParts.text
                    name_code = $nameParts.code
                    mod_code = $mod.Code
                    raw_type = $mod.type
                    is_perfect = $mod.IsPerfect
                    mod_text = Convert-ModDisplayText (Convert-HtmlText $mod.str)
                    tags = ($tags -join ",")
                    mod_families = ($families -join ",")
                    fossil_no = ($fossilTags -join ",")
                    adds_no = ($addsNo -join ",")
                    spawn_no = ($spawnNo -join ",")
                    mod_fossil_item = ($modFossilItems -join ",")
                    drop_chance = $mod.DropChance
                    hover = $mod.hover
                    raw_name_html = $mod.Name
                    raw_mod_html = $mod.str
                    source = "$($category.url)#ModifiersCalc"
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
                $rows.Add([pscustomobject]$row)
            }
        }
    }
}

$jsonPath = Join-Path (Get-Location) $OutputJson
$csvPath = Join-Path (Get-Location) $OutputCsv
$jsonDir = Split-Path -Parent $jsonPath
$csvDir = Split-Path -Parent $csvPath
New-Item -ItemType Directory -Path $jsonDir -Force | Out-Null
New-Item -ItemType Directory -Path $csvDir -Force | Out-Null

$rows |
    ConvertTo-Json -Depth 6 |
    Set-Content -LiteralPath $jsonPath -Encoding utf8

$rows |
    Export-Csv -LiteralPath $csvPath -NoTypeInformation -Encoding utf8

Write-Host "Wrote $($rows.Count) modifier rows from $($categoryLinks.Count) categories to:"
Write-Host "  $jsonPath"
Write-Host "  $csvPath"
