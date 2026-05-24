#Requires -Version 7.0

function Get-Poe2DbCleanGemTags {
    param(
        [AllowEmptyString()]
        [string]$RawTags = "",
        [Parameter(Mandatory = $true)][string]$Slug,
        [string]$Name = ""
    )

    if ([string]::IsNullOrWhiteSpace($RawTags)) {
        return ""
    }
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

    if ($Name -ne "") {
        $parts = @($parts | Where-Object { $_ -ne $Name })
    }

    return ($parts -join " ")
}

function Get-Poe2DbGemTagKeywordsFromHtml {
    param(
        [Parameter(Mandatory = $true)][string]$Html
    )

    $keywords = New-Object System.Collections.Generic.List[string]
    $seen = @{}
    foreach ($match in [regex]::Matches($Html, 'data-keyword="([^"]+)"')) {
        $keyword = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value).Trim()
        if ($keyword -eq "" -or $seen.ContainsKey($keyword)) {
            continue
        }
        $seen[$keyword] = $true
        [void]$keywords.Add($keyword)
    }
    foreach ($match in [regex]::Matches($Html, 'class="GemTags KeywordPopups"[^>]*href="([^"]+)"')) {
        $keyword = [System.Net.WebUtility]::HtmlDecode($match.Groups[1].Value).Trim()
        if ($keyword -eq "" -or $seen.ContainsKey($keyword)) {
            continue
        }
        $seen[$keyword] = $true
        [void]$keywords.Add($keyword)
    }

    return @($keywords.ToArray())
}

function Get-Poe2DbGemRawTagsFromPageHtml {
    param(
        [Parameter(Mandatory = $true)][string]$Html,
        [Parameter(Mandatory = $true)][string]$Slug,
        [string]$Name = ""
    )

    $labels = New-Object System.Collections.Generic.List[string]
    foreach ($pattern in @(
        'class="GemTags KeywordPopups"[^>]*>([^<]+)</a>',
        'class="KeywordPopups"[^>]*data-keyword="[^"]+"[^>]*>([^<]+)</a>'
    )) {
        foreach ($match in [regex]::Matches($Html, $pattern)) {
            $label = Convert-Poe2dbHtmlText $match.Groups[1].Value
            if ($label -ne "") {
                [void]$labels.Add($label)
            }
        }
        if ($labels.Count -gt 0) {
            break
        }
    }

    if ($labels.Count -eq 0) {
        return ""
    }

    return Get-Poe2DbCleanGemTags -RawTags ($labels -join " ") -Slug $Slug -Name $Name
}
