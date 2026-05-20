#Requires -Version 7.0

param(
    [string]$OutputDir = "data\skills",
    [int]$DelayMilliseconds = 120
)

. (Join-Path $PSScriptRoot '_InitializeUtf8Console.ps1')

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot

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

function Get-NumberBefore([string]$Text, [string]$Token) {
    $match = [regex]::Match($Text, "(\d+)\s*$Token")
    if ($match.Success) {
        return [int]$match.Groups[1].Value
    }
    return 0
}

function Get-PropertyText([string]$Html, [string]$Label) {
    $pattern = "(?s)<div class=""property"">\s*$Label\s*:\s*<span[^>]*>(.*?)</span></div>"
    $match = [regex]::Match($Html, $pattern)
    if ($match.Success) {
        return Convert-HtmlText $match.Groups[1].Value
    }
    return ""
}

function Get-CleanTags([string]$RawTags, [string]$Slug, [string]$Name) {
    $parts = @($RawTags -split '\s+' | Where-Object { $_ -ne "" })
    if ($parts.Count -eq 0) {
        return ""
    }

    $decodedSlug = [System.Net.WebUtility]::UrlDecode($Slug)
    $slugTail = $decodedSlug -replace '[_-]+', ' '
    $slugWords = @($slugTail -split '\s+' | Where-Object { $_ -ne "" })
    while ($slugWords.Count -gt 0 -and $parts.Count -ge $slugWords.Count) {
        $tail = @($parts[($parts.Count - $slugWords.Count)..($parts.Count - 1)])
        $matchesTail = $true
        for ($i = 0; $i -lt $slugWords.Count; $i++) {
            if ($tail[$i].ToLowerInvariant() -ne $slugWords[$i].ToLowerInvariant()) {
                $matchesTail = $false
                break
            }
        }
        if (-not $matchesTail) {
            break
        }
        if ($parts.Count -eq $slugWords.Count) {
            $parts = @()
        } else {
            $parts = @($parts[0..($parts.Count - $slugWords.Count - 1)])
        }
        break
    }

    if ($parts.Count -gt 0 -and $parts[-1] -match '^[A-Za-z][A-Za-z0-9''-]*$') {
        if ($parts.Count -eq 1) {
            $parts = @()
        } else {
            $parts = @($parts[0..($parts.Count - 2)])
        }
    }

    return ($parts | Where-Object { $_ -ne $Name }) -join " "
}

# 停用：poe2db.tw 技能頁的等級需求表資料不可靠，不再抓取或寫入 level_requirements。
# function Read-LevelRequirements([string]$Html) {
#     $levelHeader = U @(0x7B49,0x7D1A)
#     $requiredLevelHeader = U @(0x9700,0x8981,0x7B49,0x7D1A)
#     $strengthHeader = U @(0x529B,0x91CF)
#     $dexterityHeader = U @(0x654F,0x6377)
#     $intelligenceHeader = U @(0x667A,0x6167)
#
#     $tables = [regex]::Matches($Html, '(?s)<table[^>]*>.*?</table>')
#     foreach ($tableMatch in $tables) {
#         $table = $tableMatch.Value
#         $headerMatches = [regex]::Matches($table, '(?s)<th[^>]*>(.*?)</th>')
#         $headers = @($headerMatches | ForEach-Object { Convert-HtmlText $_.Groups[1].Value })
#         if (($headers -notcontains $levelHeader) -or ($headers -notcontains $requiredLevelHeader)) {
#             continue
#         }
#
#         $rows = New-Object System.Collections.Generic.List[object]
#         $rowMatches = [regex]::Matches($table, '(?s)<tr>(.*?)</tr>')
#         foreach ($rowMatch in $rowMatches) {
#             $cellMatches = [regex]::Matches($rowMatch.Groups[1].Value, '(?s)<td[^>]*>(.*?)</td>')
#             if ($cellMatches.Count -eq 0) {
#                 continue
#             }
#
#             $cells = @($cellMatches | ForEach-Object { Convert-HtmlText $_.Groups[1].Value })
#             $entry = [ordered]@{
#                 gem_level = $null
#                 required_level = $null
#                 required_strength = 0
#                 required_dexterity = 0
#                 required_intelligence = 0
#             }
#
#             for ($i = 0; $i -lt $headers.Count -and $i -lt $cells.Count; $i++) {
#                 $value = $cells[$i]
#                 if ($value -eq "") {
#                     continue
#                 }
#                 if ($headers[$i] -eq $levelHeader) {
#                     $entry.gem_level = [int]$value
#                 } elseif ($headers[$i] -eq $requiredLevelHeader) {
#                     $entry.required_level = [int]$value
#                 } elseif ($headers[$i] -eq $strengthHeader) {
#                     $entry.required_strength = [int]$value
#                 } elseif ($headers[$i] -eq $dexterityHeader) {
#                     $entry.required_dexterity = [int]$value
#                 } elseif ($headers[$i] -eq $intelligenceHeader) {
#                     $entry.required_intelligence = [int]$value
#                 }
#             }
#
#             if ($null -ne $entry.gem_level) {
#                 $rows.Add([pscustomobject]$entry)
#             }
#         }
#         return $rows.ToArray()
#     }
#
#     return @()
# }

function Read-GemDetails([string]$Slug) {
    $strength = U @(0x529B,0x91CF)
    $dexterity = U @(0x654F,0x6377)
    $intelligence = U @(0x667A,0x6167)
    $reservationLabel = U @(0x4FDD,0x7559)
    $extraReservationLabel = "$(U @(0x984D,0x5916))$reservationLabel"
    $spirit = U @(0x7CBE,0x9B42)

    $url = "https://poe2db.tw/tw/$Slug"
    $html = (Invoke-WebRequest -Uri $url -UseBasicParsing).Content
    if ($DelayMilliseconds -gt 0) {
        Start-Sleep -Milliseconds $DelayMilliseconds
    }

    $supportReqMatch = [regex]::Match($html, '(?s)<div class="requirements"><a href="Support_Gem_Requirements".*?</a>\s*.\s*(.*?)</div>')
    $supportReqText = if ($supportReqMatch.Success) { Convert-HtmlText $supportReqMatch.Groups[1].Value } else { "" }
    $reservationText = Get-PropertyText $html $reservationLabel
    $extraReservationText = Get-PropertyText $html $extraReservationLabel

    return [ordered]@{
        source_url = $url
        support_requirement_text = $supportReqText
        support_required_strength = Get-NumberBefore $supportReqText $strength
        support_required_dexterity = Get-NumberBefore $supportReqText $dexterity
        support_required_intelligence = Get-NumberBefore $supportReqText $intelligence
        reservation_text = $reservationText
        reservation_spirit = Get-NumberBefore $reservationText $spirit
        extra_reservation_text = $extraReservationText
        extra_reservation_spirit = Get-NumberBefore $extraReservationText $spirit
        # level_requirements = @(Read-LevelRequirements $html)  # 停用：poe2db 等級需求表不可靠
    }
}

function Read-TableGemRows([string]$Page, [string]$GemClass) {
    $html = (Invoke-WebRequest -Uri "https://poe2db.tw/tw/$Page" -UseBasicParsing).Content
    $rows = [regex]::Matches($html, '(?s)<tr data-tags=.*?(?=<tr data-tags=|</tbody>)')
    foreach ($row in $rows) {
        $link = [regex]::Match($row.Value, 'href="/tw/([^"]+)"[^>]*>([^<]+)</a>')
        if (-not $link.Success) {
            continue
        }

        $cut = [regex]::Match($row.Value, '</a>\s*\((\d+)\)')
        $tags = [regex]::Match($row.Value, "data-tags='([^']*)'")
        $slug = [System.Net.WebUtility]::HtmlDecode($link.Groups[1].Value)
        $name = [System.Net.WebUtility]::HtmlDecode($link.Groups[2].Value)
        [pscustomobject]@{
            gem_class = $GemClass
            source_page = $Page
            slug = $slug
            name = $name
            cut_level = if ($cut.Success) { [int]$cut.Groups[1].Value } else { $null }
            raw_tags = if ($tags.Success) {
                Get-CleanTags ([System.Net.WebUtility]::HtmlDecode($tags.Groups[1].Value)) $slug $name
            } else { "" }
        }
    }
}

function Read-LineageGemRows() {
    $page = "Lineage_Supports"
    $html = (Invoke-WebRequest -Uri "https://poe2db.tw/tw/$page" -UseBasicParsing).Content
    $cards = [regex]::Matches(
        $html,
        '(?s)<div class="col"><div class="d-flex border-top rounded">.*?(?=<div class="col"><div class="d-flex border-top rounded">|<div class=.clearfix)'
    )

    foreach ($card in $cards) {
        $link = [regex]::Match($card.Value, 'href="/tw/([^"]+)"[^>]*>([^<]+)</a>')
        if (-not $link.Success) {
            continue
        }
        $slug = [System.Net.WebUtility]::HtmlDecode($link.Groups[1].Value)
        $name = [System.Net.WebUtility]::HtmlDecode($link.Groups[2].Value)
        $tagMatches = [regex]::Matches($card.Value, 'class="GemTags KeywordPopups"[^>]*>([^<]+)</a>')
        $tags = @($tagMatches | ForEach-Object { [System.Net.WebUtility]::HtmlDecode($_.Groups[1].Value) })

        [pscustomobject]@{
            gem_class = "lineage_support_gem_skill"
            source_page = $page
            slug = $slug
            name = $name
            cut_level = $null
            raw_tags = Get-CleanTags ($tags -join " ") $slug $name
        }
    }
}

function New-SkillRecord($sample, $details) {
    [pscustomobject]@{
        gem_class = $sample.gem_class
        source_page = $sample.source_page
        slug = $sample.slug
        name = $sample.name
        cut_level = $sample.cut_level
        raw_tags = $sample.raw_tags
        source_url = $details.source_url
        support_requirement_text = $details.support_requirement_text
        support_required_strength = $details.support_required_strength
        support_required_dexterity = $details.support_required_dexterity
        support_required_intelligence = $details.support_required_intelligence
        reservation_text = $details.reservation_text
        reservation_spirit = $details.reservation_spirit
        extra_reservation_text = $details.extra_reservation_text
        extra_reservation_spirit = $details.extra_reservation_spirit
        # level_requirements = $LevelRequirements  # 停用：poe2db 等級需求表不可靠
    }
}

function Save-Json([array]$Rows, [string]$Path) {
    $Rows |
        ConvertTo-Json -Depth 8 |
        Set-Content -LiteralPath $Path -Encoding utf8
}

function Save-Csv([array]$Rows, [string]$Path) {
    $Rows |
        Export-Csv -LiteralPath $Path -NoTypeInformation -Encoding utf8
}

$outputPath = if ([System.IO.Path]::IsPathRooted($OutputDir)) {
    $OutputDir
} else {
    Join-Path $RepoRoot $OutputDir
}
New-Item -ItemType Directory -Path $outputPath -Force | Out-Null

$lineageRows = New-Object System.Collections.Generic.List[object]
$supportRows = New-Object System.Collections.Generic.List[object]
$spiritRows = New-Object System.Collections.Generic.List[object]
$skillRows = New-Object System.Collections.Generic.List[object]
$lineageSlugs = @{}
$supportSlugs = @{}
$spiritSlugs = @{}
$skillSlugs = @{}

foreach ($sample in (Read-LineageGemRows)) {
    if ($lineageSlugs.ContainsKey($sample.slug)) {
        continue
    }
    Write-Host "Fetching lineage / $($sample.name) <$($sample.slug)>"
    $details = Read-GemDetails $sample.slug
    $lineageSlugs[$sample.slug] = $true
    $lineageRows.Add((New-SkillRecord $sample $details))
}

foreach ($sample in (Read-TableGemRows "Support_Gems" "support_gem_skill")) {
    if ($lineageSlugs.ContainsKey($sample.slug)) {
        continue
    }
    if ($supportSlugs.ContainsKey($sample.slug)) {
        continue
    }
    Write-Host "Fetching support / $($sample.name) <$($sample.slug)>"
    $details = Read-GemDetails $sample.slug
    $supportSlugs[$sample.slug] = $true
    $supportRows.Add((New-SkillRecord $sample $details))
}

foreach ($sample in (Read-TableGemRows "Spirit_Gems" "spirit_gem_skill")) {
    if ($spiritSlugs.ContainsKey($sample.slug)) {
        continue
    }
    Write-Host "Fetching spirit / $($sample.name) <$($sample.slug)>"
    $details = Read-GemDetails $sample.slug
    $spiritSlugs[$sample.slug] = $true
    # $minimumGemLevel = if ($null -ne $sample.cut_level) { [int]$sample.cut_level } else { 1 }
    # $levels = @($details.level_requirements | Where-Object { $_.gem_level -ge $minimumGemLevel -and $_.gem_level -le 20 })
    $spiritRows.Add((New-SkillRecord $sample $details))
}

foreach ($sample in (Read-TableGemRows "Skill_Gems" "skill_gem_skill")) {
    if ($spiritSlugs.ContainsKey($sample.slug)) {
        continue
    }
    if ($skillSlugs.ContainsKey($sample.slug)) {
        continue
    }
    Write-Host "Fetching skill / $($sample.name) <$($sample.slug)>"
    $details = Read-GemDetails $sample.slug
    if ($details.reservation_spirit -gt 0) {
        $spiritSample = [pscustomobject]@{
            gem_class = "spirit_gem_skill"
            source_page = "Skill_Gems"
            slug = $sample.slug
            name = $sample.name
            cut_level = $sample.cut_level
            raw_tags = $sample.raw_tags
        }
        $spiritSlugs[$sample.slug] = $true
        # $minimumGemLevel = if ($null -ne $sample.cut_level) { [int]$sample.cut_level } else { 1 }
        # $levels = @($details.level_requirements | Where-Object { $_.gem_level -ge $minimumGemLevel -and $_.gem_level -le 20 })
        $spiritRows.Add((New-SkillRecord $spiritSample $details))
        continue
    }
    # $minimumSkillLevel = if ($null -ne $sample.cut_level) { [int]$sample.cut_level } else { 1 }
    # $skillLevels = @($details.level_requirements | Where-Object { $_.gem_level -ge $minimumSkillLevel -and $_.gem_level -le 20 })
    $skillSlugs[$sample.slug] = $true
    $skillRows.Add((New-SkillRecord $sample $details))
}

$lineageArray = @($lineageRows.ToArray())
$supportArray = @($supportRows.ToArray())
$spiritArray = @($spiritRows.ToArray())
$skillArray = @($skillRows.ToArray())
$allRows = @($lineageArray) + @($supportArray) + @($spiritArray) + @($skillArray)

$outputs = @(
    @{ rows = $lineageArray; name = "poe2_lineage_support_gems_tw" },
    @{ rows = $supportArray; name = "poe2_support_gems_tw" },
    @{ rows = $spiritArray; name = "poe2_spirit_gems_tw" },
    @{ rows = $skillArray; name = "poe2_skill_gems_tw" },
    @{ rows = @($allRows); name = "poe2_gems_tw" }
)

foreach ($output in $outputs) {
    Save-Json $output.rows (Join-Path $outputPath "$($output.name).json")
    Save-Csv $output.rows (Join-Path $outputPath "$($output.name).csv")
}

Write-Host "Wrote:"
foreach ($output in $outputs) {
    Write-Host "  $($output.name): $($output.rows.Count)"
}
