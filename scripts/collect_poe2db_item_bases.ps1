#Requires -Version 7.0

param(
    [string]$OutputJson = "data/poe2_item_bases_tw.json",
    [string]$OutputCsv = "data/poe2_item_bases_tw.csv"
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

$oneHand = U @(0x55AE,0x624B,0x6B66,0x5668)
$twoHand = U @(0x96D9,0x624B,0x6B66,0x5668)
$offHand = U @(0x526F,0x624B)
$armour = U @(0x8B77,0x7532)
$requirements = U @(0x9700,0x6C42)
$level = U @(0x7B49,0x7D1A)
$strength = U @(0x529B,0x91CF)
$dexterity = U @(0x654F,0x6377)
$intelligence = U @(0x667A,0x6167)
$shortStrength = U @(0x529B)
$shortDexterity = U @(0x654F)
$shortIntelligence = U @(0x667A)
$fullWidthOpenParen = U @(0xFF08)
$fullWidthCloseParen = U @(0xFF09)

$categories = @(
    @{ group = $oneHand; name = (U @(0x722A)); slug = "Claws" },
    @{ group = $oneHand; name = (U @(0x5315,0x9996)); slug = "Daggers" },
    @{ group = $oneHand; name = (U @(0x6CD5,0x6756)); slug = "Wands" },
    @{ group = $oneHand; name = (U @(0x55AE,0x624B,0x528D)); slug = "One_Hand_Swords" },
    @{ group = $oneHand; name = (U @(0x55AE,0x624B,0x65A7)); slug = "One_Hand_Axes" },
    @{ group = $oneHand; name = (U @(0x55AE,0x624B,0x9318)); slug = "One_Hand_Maces" },
    @{ group = $oneHand; name = (U @(0x6B0A,0x6756)); slug = "Sceptres" },
    @{ group = $oneHand; name = (U @(0x9577,0x77DB)); slug = "Spears" },
    @{ group = $oneHand; name = (U @(0x93C8,0x9318)); slug = "Flails" },

    @{ group = $twoHand; name = (U @(0x5F13)); slug = "Bows" },
    @{ group = $twoHand; name = (U @(0x9577,0x6756)); slug = "Staves" },
    @{ group = $twoHand; name = (U @(0x96D9,0x624B,0x528D)); slug = "Two_Hand_Swords" },
    @{ group = $twoHand; name = (U @(0x96D9,0x624B,0x65A7)); slug = "Two_Hand_Axes" },
    @{ group = $twoHand; name = (U @(0x96D9,0x624B,0x9318)); slug = "Two_Hand_Maces" },
    @{ group = $twoHand; name = (U @(0x7D30,0x6756)); slug = "Quarterstaves" },
    @{ group = $twoHand; name = (U @(0x5341,0x5B57,0x5F13)); slug = "Crossbows" },
    @{ group = $twoHand; name = (U @(0x9677,0x9631)); slug = "Traps" },
    @{ group = $twoHand; name = (U @(0x9B54,0x7B26)); slug = "Talismans" },

    @{ group = $offHand; name = (U @(0x7BAD,0x888B)); slug = "Quivers" },
    @{ group = $offHand; name = (U @(0x76FE)); slug = "Shields" },
    @{ group = $offHand; name = (U @(0x8F15,0x76FE)); slug = "Bucklers" },
    @{ group = $offHand; name = (U @(0x6CD5,0x5668)); slug = "Foci" },

    @{ group = $armour; name = (U @(0x624B,0x5957)); slug = "Gloves" },
    @{ group = $armour; name = (U @(0x978B,0x5B50)); slug = "Boots" },
    @{ group = $armour; name = (U @(0x80F8,0x7532)); slug = "Body_Armours" },
    @{ group = $armour; name = (U @(0x982D,0x90E8)); slug = "Helmets" }
)

function Convert-HtmlText([string]$Text) {
    return [System.Net.WebUtility]::HtmlDecode(($Text -replace "<[^>]+>", "")).Trim()
}

function Get-RequirementValue([string]$Text, [string]$Attribute) {
    $match = [regex]::Match($Text, "(\d+)\s*$Attribute")
    if ($match.Success) {
        return [int]$match.Groups[1].Value
    }
    return 0
}

function Get-AttributeCode([int]$Strength, [int]$Dexterity, [int]$Intelligence) {
    $hasStrength = $Strength -gt 0
    $hasDexterity = $Dexterity -gt 0
    $hasIntelligence = $Intelligence -gt 0

    if ($hasStrength -and $hasDexterity -and $hasIntelligence) {
        return "$shortStrength$shortDexterity$shortIntelligence"
    }
    if ($hasStrength -and $hasDexterity) {
        return "$shortStrength$shortDexterity"
    }
    if ($hasStrength -and $hasIntelligence) {
        return "$shortStrength$shortIntelligence"
    }
    if ($hasDexterity -and $hasIntelligence) {
        return "$shortIntelligence$shortDexterity"
    }
    if ($hasStrength) {
        return $shortStrength
    }
    if ($hasDexterity) {
        return $shortDexterity
    }
    if ($hasIntelligence) {
        return $shortIntelligence
    }
    return ""
}

$items = New-Object System.Collections.Generic.List[object]
$seen = @{}
$requirementsPattern = "(?s)<div class=""requirements"">(.*?)</div>"

foreach ($category in $categories) {
    $url = "https://poe2db.tw/tw/$($category.slug)"
    Write-Host "Fetching $($category.group) / $($category.name) <$url>"

    $html = (Invoke-WebRequest -Uri $url -UseBasicParsing).Content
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
        $requirementsText = ""
        $requirementsMatch = [regex]::Match($block, $requirementsPattern)
        if ($requirementsMatch.Success) {
            $requirementsText = Convert-HtmlText $requirementsMatch.Groups[1].Value
            $levelMatch = [regex]::Match($requirementsText, "$level\s*(\d+)")
            if ($levelMatch.Success) {
                $requirementLevel = [int]$levelMatch.Groups[1].Value
            }
            $requirementStrength = Get-RequirementValue $requirementsText $strength
            $requirementDexterity = Get-RequirementValue $requirementsText $dexterity
            $requirementIntelligence = Get-RequirementValue $requirementsText $intelligence
        }

        $itemSlug = [System.Net.WebUtility]::HtmlDecode($nameMatch.Groups[1].Value)
        $dedupeKey = "$($category.slug)|$itemSlug|$requirementLevel"
        if ($seen.ContainsKey($dedupeKey)) {
            continue
        }
        $seen[$dedupeKey] = $true

        $attributeCode = ""
        $attributeCategory = ""
        if (($category.group -eq $armour) -or ($category.slug -eq "Shields") -or ($category.slug -eq "Bucklers")) {
            $attributeCode = Get-AttributeCode $requirementStrength $requirementDexterity $requirementIntelligence
            if ($attributeCode -ne "") {
                $attributeCategory = "$($category.name)$fullWidthOpenParen$attributeCode$fullWidthCloseParen"
            }
        }

        $items.Add([ordered]@{
            group = $category.group
            category = $category.name
            category_slug = $category.slug
            name = Convert-HtmlText $nameMatch.Groups[2].Value
            requirement_level = $requirementLevel
            requirement_strength = $requirementStrength
            requirement_dexterity = $requirementDexterity
            requirement_intelligence = $requirementIntelligence
            attribute_code = $attributeCode
            attribute_category = $attributeCategory
            item_slug = $itemSlug
            source = $url
        })
    }
}

$jsonPath = Join-Path (Get-Location) $OutputJson
$csvPath = Join-Path (Get-Location) $OutputCsv
$jsonDir = Split-Path -Parent $jsonPath
$csvDir = Split-Path -Parent $csvPath
New-Item -ItemType Directory -Path $jsonDir -Force | Out-Null
New-Item -ItemType Directory -Path $csvDir -Force | Out-Null

$items |
    ConvertTo-Json -Depth 4 |
    Set-Content -LiteralPath $jsonPath -Encoding utf8

$items |
    Export-Csv -LiteralPath $csvPath -NoTypeInformation -Encoding utf8

Write-Host "Wrote $($items.Count) item bases to:"
Write-Host "  $jsonPath"
Write-Host "  $csvPath"
