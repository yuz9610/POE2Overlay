#Requires -Version 7.0

function Invoke-Poe2DbFetchSingleSkillPage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$Slug,
        $IndexMeta = $null
    )

    $relativePath = "skills/pages/$Slug.$Locale.json"
    if (Test-Poe2DbSkipForRetryOnly -Context $Context -RelativePath $relativePath) {
        Update-Poe2DbFetchProgress -Context $Context
        return $true
    }
    if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
        return $true
    }

    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "skills" -Locale $Locale -Message "Fetching $Slug"
    $pageUrl = Build-Poe2DbUrl -Locale $Locale -Slug $Slug
    try {
        $gemClass = "skill_gem_skill"
        $sourcePage = $Slug
        if ($null -ne $IndexMeta) {
            if ($IndexMeta.gem_class) {
                $gemClass = [string]$IndexMeta.gem_class
            }
            if ($IndexMeta.source_page) {
                $sourcePage = [string]$IndexMeta.source_page
            }
        }
        $row = Read-Poe2DbGemPageRow `
            -Context $Context `
            -Locale $Locale `
            -Slug $Slug `
            -GemClass $gemClass `
            -SourcePage $sourcePage `
            -IndexMeta $IndexMeta
        if ($row.name -eq "") {
            Add-Poe2DbFetchError -Context $Context -Domain "skills" -Locale $Locale -SourceUrl $pageUrl -Message "Skill page missing display name for slug '$Slug'" -ErrorKind parse
            return $false
        }

        Write-Poe2DbStagingArtifact `
            -Context $Context `
            -Domain "skills" `
            -RelativePath $relativePath `
            -Locale $Locale `
            -SourceUrl $pageUrl `
            -SourceSlug $Slug `
            -Rows @($row)

        return $true
    } catch {
        Add-Poe2DbFetchError -Context $Context -Domain "skills" -Locale $Locale -SourceUrl $pageUrl -Message $_.Exception.Message -ErrorKind fetch
        return $false
    }
}

function Invoke-Poe2DbFetchSingleAreaSectionPage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$SectionSlug
    )

    $localePath = Get-Poe2DbLocalePath $Locale
    $sectionRelativePath = "areas/sections/$SectionSlug.$Locale.json"
    if (Test-Poe2DbSkipForRetryOnly -Context $Context -RelativePath $sectionRelativePath) {
        Update-Poe2DbFetchProgress -Context $Context
        return $true
    }
    if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionRelativePath) {
        return $true
    }

    $sectionUrl = Build-Poe2DbUrl -Locale $Locale -Slug $SectionSlug
    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Locale $Locale -Message "Fetching section $SectionSlug"
    try {
        $sectionHtml = Invoke-Poe2DbRequest -Context $Context -Url $sectionUrl
        $sectionRows = Read-Poe2DbSectionAreaTable -Html $sectionHtml -LocalePath $localePath -SectionSlug $SectionSlug
        if ($sectionRows.Count -eq 0) {
            Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $Locale -SourceUrl $sectionUrl -Message "Section page missing Area table for '$SectionSlug'" -ErrorKind parse
            return $false
        }

        Write-Poe2DbStagingArtifact `
            -Context $Context `
            -Domain "areas" `
            -RelativePath $sectionRelativePath `
            -Locale $Locale `
            -SourceUrl $sectionUrl `
            -SourceSlug $SectionSlug `
            -SourcePage $SectionSlug `
            -Rows $sectionRows

        return $true
    } catch {
        Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $Locale -SourceUrl $sectionUrl -Message $_.Exception.Message -ErrorKind fetch
        return $false
    }
}

function Invoke-Poe2DbFetchSingleAreaMapPage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$MapSlug
    )

    $relativePath = "areas/pages/$MapSlug.$Locale.json"
    if (Test-Poe2DbSkipForRetryOnly -Context $Context -RelativePath $relativePath) {
        Update-Poe2DbFetchProgress -Context $Context
        return $true
    }
    if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
        return $true
    }

    $pageUrl = Build-Poe2DbUrl -Locale $Locale -Slug $MapSlug
    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "areas" -Locale $Locale -Message "Fetching map $MapSlug"
    try {
        $pageHtml = Invoke-Poe2DbRequest -Context $Context -Url $pageUrl
        $row = Read-Poe2DbAreaPageRow -Html $pageHtml -Slug $MapSlug
        if ($row.displayName -eq "") {
            Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $Locale -SourceUrl $pageUrl -Message "Area page missing display name for slug '$MapSlug'" -ErrorKind parse
            return $false
        }

        Write-Poe2DbStagingArtifact `
            -Context $Context `
            -Domain "areas" `
            -RelativePath $relativePath `
            -Locale $Locale `
            -SourceUrl $pageUrl `
            -SourceSlug $MapSlug `
            -Rows @($row)

        return $true
    } catch {
        Add-Poe2DbFetchError -Context $Context -Domain "areas" -Locale $Locale -SourceUrl $pageUrl -Message $_.Exception.Message -ErrorKind fetch
        return $false
    }
}

function Invoke-Poe2DbFetchSingleItemBaseCategoryPage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$CategorySlug
    )

    $relativePath = "item-bases/categories/$CategorySlug.$Locale.json"
    if (Test-Poe2DbSkipForRetryOnly -Context $Context -RelativePath $relativePath) {
        Update-Poe2DbFetchProgress -Context $Context
        return $true
    }
    if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
        return $true
    }

    $category = $null
    foreach ($plan in @($Context.Plans["item-bases"])) {
        if ([string]$plan.locale -ne $Locale) {
            continue
        }
        $category = @($plan.categories) | Where-Object { $_.slug -eq $CategorySlug } | Select-Object -First 1
        if ($null -ne $category) {
            break
        }
    }
    if ($null -eq $category) {
        $categories = Get-Poe2DbItemBaseCategories
        $category = $categories | Where-Object { $_.slug -eq $CategorySlug } | Select-Object -First 1
    }
    if ($null -eq $category) {
        return $false
    }

    $url = Build-Poe2DbUrl -Locale $Locale -Slug $CategorySlug
    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "item-bases" -Locale $Locale -Message "Fetching $CategorySlug"
    try {
        $rows = Read-Poe2DbItemBaseCategoryRows -Context $Context -Locale $Locale -Category $category
        if ($rows.Count -eq 0) {
            Add-Poe2DbFetchError -Context $Context -Domain "item-bases" -Locale $Locale -SourceUrl $url -Message "No item rows parsed for category '$CategorySlug'" -ErrorKind parse
            return $false
        }

        Write-Poe2DbStagingArtifact `
            -Context $Context `
            -Domain "item-bases" `
            -RelativePath $relativePath `
            -Locale $Locale `
            -SourceUrl $url `
            -SourceSlug $CategorySlug `
            -Rows $rows

        return $true
    } catch {
        Add-Poe2DbFetchError -Context $Context -Domain "item-bases" -Locale $Locale -SourceUrl $url -Message $_.Exception.Message -ErrorKind fetch
        return $false
    }
}

function Invoke-Poe2DbFetchSingleModifierCategoryPage {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Locale,
        [Parameter(Mandatory = $true)][string]$CategorySlug
    )

    $relativePath = "modifiers/categories/$CategorySlug.$Locale.json"
    if (Test-Poe2DbSkipForRetryOnly -Context $Context -RelativePath $relativePath) {
        Update-Poe2DbFetchProgress -Context $Context
        return $true
    }
    if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
        return $true
    }

    $category = $null
    foreach ($plan in @($Context.Plans.modifiers)) {
        if ([string]$plan.locale -ne $Locale) {
            continue
        }
        $category = @($plan.categories) | Where-Object { $_.category_slug -eq $CategorySlug } | Select-Object -First 1
        if ($null -ne $category) {
            break
        }
    }
    if ($null -eq $category) {
        return $false
    }

    $url = Build-Poe2DbUrl -Locale $Locale -Slug $CategorySlug -Fragment "ModifiersCalc"
    Update-Poe2DbFetchStatus -Context $Context -State "running" -Phase "modifiers" -Locale $Locale -Message "Fetching $CategorySlug"
    try {
        $rows = Read-Poe2DbModifierCategoryRows -Context $Context -Locale $Locale -Category $category
        if ($rows.Count -eq 0) {
            Add-Poe2DbFetchError -Context $Context -Domain "modifiers" -Locale $Locale -SourceUrl $url -Message "No modifier rows parsed for '$CategorySlug'" -ErrorKind parse
            return $false
        }

        Write-Poe2DbStagingArtifact `
            -Context $Context `
            -Domain "modifiers" `
            -RelativePath $relativePath `
            -Locale $Locale `
            -SourceUrl $url `
            -SourceSlug $CategorySlug `
            -Rows $rows

        return $true
    } catch {
        Add-Poe2DbFetchError -Context $Context -Domain "modifiers" -Locale $Locale -SourceUrl $url -Message $_.Exception.Message -ErrorKind fetch
        return $false
    }
}
