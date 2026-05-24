#Requires -Version 7.0

function Initialize-Poe2DbPageKeyUnions {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if ($null -eq $Context.PageKeyUnions) {
        $Context.PageKeyUnions = @{}
    }
}

function Set-Poe2DbPageKeyUnion {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Group,
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [string[]]$Keys
    )

    Initialize-Poe2DbPageKeyUnions -Context $Context
    $unique = New-Object System.Collections.Generic.HashSet[string]
    foreach ($key in @($Keys)) {
        if ($key -ne "") {
            [void]$unique.Add([string]$key)
        }
    }
    $Context.PageKeyUnions[$Group] = @($unique | Sort-Object)
}

function Add-Poe2DbPageKeysToUnion {
    param(
        [Parameter(Mandatory = $true)]$Context,
        [Parameter(Mandatory = $true)][string]$Group,
        [Parameter(Mandatory = $true)]
        [AllowEmptyCollection()]
        [string[]]$Keys
    )

    Initialize-Poe2DbPageKeyUnions -Context $Context
    $existing = New-Object System.Collections.Generic.HashSet[string]
    if ($Context.PageKeyUnions.ContainsKey($Group)) {
        foreach ($key in @($Context.PageKeyUnions[$Group])) {
            [void]$existing.Add([string]$key)
        }
    }
    foreach ($key in @($Keys)) {
        if ($key -ne "") {
            [void]$existing.Add([string]$key)
        }
    }
    $Context.PageKeyUnions[$Group] = @($existing | Sort-Object)
}

function Merge-Poe2DbSkillsDiscoveryUnion {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.skills) {
        return
    }

    $union = New-Object System.Collections.Generic.HashSet[string]
    foreach ($plan in @($Context.Plans.skills)) {
        foreach ($slug in @($plan.slugs)) {
            if ($slug -ne "") {
                [void]$union.Add([string]$slug)
            }
        }
    }

    $merged = @($union | Sort-Object)
    Set-Poe2DbPageKeyUnion -Context $Context -Group "skills-pages" -Keys $merged

    $normalized = @()
    foreach ($plan in @($Context.Plans.skills)) {
        $plan.slugs = @($merged)
        $normalized += ,$plan
    }
    $Context.Plans.skills = @($normalized)
}

function Merge-Poe2DbAreasDiscoveryUnion {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.areas) {
        return
    }

    $union = New-Object System.Collections.Generic.HashSet[string]
    foreach ($plan in @($Context.Plans.areas)) {
        foreach ($sectionSlug in @($plan.targetSections)) {
            if ($sectionSlug -ne "") {
                [void]$union.Add([string]$sectionSlug)
            }
        }
    }

    $merged = @($union | Sort-Object)
    Set-Poe2DbPageKeyUnion -Context $Context -Group "areas-sections" -Keys $merged

    $normalized = @()
    foreach ($plan in @($Context.Plans.areas)) {
        $plan.targetSections = @($merged)
        $normalized += ,$plan
    }
    $Context.Plans.areas = @($normalized)
}

function Merge-Poe2DbModifiersDiscoveryUnion {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans.modifiers) {
        return
    }

    $bySlug = @{}
    foreach ($plan in @($Context.Plans.modifiers)) {
        foreach ($category in @($plan.categories)) {
            $slug = [string]$category.category_slug
            if ($slug -ne "" -and -not $bySlug.ContainsKey($slug)) {
                $bySlug[$slug] = $category
            }
        }
    }

    $mergedCategories = @($bySlug.Values | Sort-Object { $_.category_slug })
    $mergedSlugs = @($mergedCategories | ForEach-Object { [string]$_.category_slug })
    Set-Poe2DbPageKeyUnion -Context $Context -Group "modifiers/categories" -Keys $mergedSlugs

    $normalized = @()
    foreach ($plan in @($Context.Plans.modifiers)) {
        $plan.categories = @($mergedCategories)
        $normalized += ,$plan
    }
    $Context.Plans.modifiers = @($normalized)
}

function Merge-Poe2DbItemBasesDiscoveryUnion {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if (-not $Context.Plans["item-bases"]) {
        return
    }

    $union = New-Object System.Collections.Generic.HashSet[string]
    foreach ($plan in @($Context.Plans["item-bases"])) {
        foreach ($category in @($plan.categories)) {
            if ($category.slug -ne "") {
                [void]$union.Add([string]$category.slug)
            }
        }
    }

    $mergedSlugs = @($union | Sort-Object)
    Set-Poe2DbPageKeyUnion -Context $Context -Group "item-bases/categories" -Keys $mergedSlugs

    $firstPlan = $Context.Plans["item-bases"] | Select-Object -First 1
    if ($null -eq $firstPlan) {
        return
    }

    $categoriesBySlug = @{}
    foreach ($category in @($firstPlan.categories)) {
        $categoriesBySlug[[string]$category.slug] = $category
    }
    $mergedCategories = @($mergedSlugs | ForEach-Object { $categoriesBySlug[$_] })

    $normalized = @()
    foreach ($plan in @($Context.Plans["item-bases"])) {
        $plan.categories = @($mergedCategories)
        $normalized += ,$plan
    }
    $Context.Plans["item-bases"] = @($normalized)
}

function Update-Poe2DbAreasMapPageUnion {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if ($Context.SmokeTest) {
        return
    }

    $union = New-Object System.Collections.Generic.HashSet[string]
    $sectionKeys = @()
    if ($Context.PageKeyUnions -and $Context.PageKeyUnions.ContainsKey("areas-sections")) {
        $sectionKeys = @($Context.PageKeyUnions["areas-sections"])
    }

    foreach ($locale in @($Context.Locales)) {
        foreach ($sectionSlug in @($sectionKeys)) {
            $sectionRelativePath = "areas/sections/$sectionSlug.$locale.json"
            if (-not (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $sectionRelativePath)) {
                continue
            }
            $existing = (Get-Content -LiteralPath (Join-Path $Context.StagingDir $sectionRelativePath) -Raw | ConvertFrom-Json).rows
            foreach ($row in @($existing)) {
                $slug = [string]$row.slug
                if ($slug -ne "") {
                    [void]$union.Add($slug)
                }
            }
        }
    }

    Set-Poe2DbPageKeyUnion -Context $Context -Group "areas-pages" -Keys @($union | Sort-Object)
}

function Get-Poe2DbPageCoverageSpecs {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $specs = New-Object System.Collections.Generic.List[object]
    $selected = @($Context.SelectedDomains)

    if ($selected -contains "skills") {
        $specs.Add([ordered]@{
            group   = "skills-pages"
            domain  = "skills"
            pattern = "skills/pages/{0}.{1}.json"
        })
    }
    if ($selected -contains "areas") {
        $specs.Add([ordered]@{
            group   = "areas-sections"
            domain  = "areas"
            pattern = "areas/sections/{0}.{1}.json"
        })
        $specs.Add([ordered]@{
            group   = "areas-pages"
            domain  = "areas"
            pattern = "areas/pages/{0}.{1}.json"
        })
    }
    if ($selected -contains "item-bases") {
        $specs.Add([ordered]@{
            group   = "item-bases/categories"
            domain  = "item-bases"
            pattern = "item-bases/categories/{0}.{1}.json"
        })
    }
    if ($selected -contains "modifiers") {
        $specs.Add([ordered]@{
            group   = "modifiers/categories"
            domain  = "modifiers"
            pattern = "modifiers/categories/{0}.{1}.json"
        })
    }

    return @($specs.ToArray())
}

function Get-Poe2DbLocalePageGaps {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    Initialize-Poe2DbPageKeyUnions -Context $Context
    $gaps = New-Object System.Collections.Generic.List[object]

    foreach ($spec in @(Get-Poe2DbPageCoverageSpecs -Context $Context)) {
        $group = [string]$spec.group
        if (-not $Context.PageKeyUnions.ContainsKey($group)) {
            continue
        }

        $keys = @($Context.PageKeyUnions[$group])
        foreach ($locale in @($Context.Locales)) {
            foreach ($pageKey in @($keys)) {
                $relativePath = [string]::Format([string]$spec.pattern, $pageKey, $locale)
                if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
                    continue
                }
                $gaps.Add([ordered]@{
                    group        = $group
                    domain       = [string]$spec.domain
                    locale       = $locale
                    pageKey      = $pageKey
                    relativePath = $relativePath
                })
            }
        }
    }

    return @($gaps.ToArray())
}

function Get-Poe2DbLocalePageExtraKeys {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    Initialize-Poe2DbPageKeyUnions -Context $Context
    $extras = New-Object System.Collections.Generic.List[object]

    foreach ($spec in @(Get-Poe2DbPageCoverageSpecs -Context $Context)) {
        $group = [string]$spec.group
        $expected = New-Object System.Collections.Generic.HashSet[string]
        if ($Context.PageKeyUnions.ContainsKey($group)) {
            foreach ($key in @($Context.PageKeyUnions[$group])) {
                [void]$expected.Add([string]$key)
            }
        }

        $pattern = [string]$spec.pattern
        $globPattern = ($pattern -f "*", "*")
        $searchRoot = Split-Path -Parent ($pattern -f "x", "y")
        $searchPath = Join-Path $Context.StagingDir $searchRoot
        if (-not (Test-Path -LiteralPath $searchPath)) {
            continue
        }

        foreach ($filePath in @(Get-ChildItem -LiteralPath $searchPath -Filter "*.json" -File -ErrorAction SilentlyContinue)) {
            $name = [System.IO.Path]::GetFileNameWithoutExtension($filePath.Name)
            $dot = $name.LastIndexOf(".")
            if ($dot -le 0) {
                continue
            }
            $pageKey = $name.Substring(0, $dot)
            $locale = $name.Substring($dot + 1)
            if (-not $expected.Contains($pageKey)) {
                $relativePath = ([string]$pattern -f $pageKey, $locale) -replace "\\", "/"
                $extras.Add([ordered]@{
                    group        = $group
                    domain       = [string]$spec.domain
                    locale       = $locale
                    pageKey      = $pageKey
                    relativePath = $relativePath
                })
            }
        }
    }

    return @($extras.ToArray())
}

function Invoke-Poe2DbLocalePageRepair {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if ($Context.SmokeTest -or $Context.RetryFailed) {
        return
    }

    Update-Poe2DbAreasMapPageUnion -Context $Context

    $maxRounds = 2
    for ($round = 1; $round -le $maxRounds; $round++) {
        $gaps = @(Get-Poe2DbLocalePageGaps -Context $Context)
        if ($gaps.Count -eq 0) {
            break
        }

        Update-Poe2DbFetchStatus `
            -Context $Context `
            -State "running" `
            -Phase "repair" `
            -Message "自动补抓语系页面 ($($gaps.Count) 项, 第 $round 轮)"

        foreach ($gap in @($gaps)) {
            $domain = [string]$gap.domain
            $locale = [string]$gap.locale
            $pageKey = [string]$gap.pageKey
            $group = [string]$gap.group

            try {
                $ok = $false
                switch ($domain) {
                    "skills" {
                        $ok = Invoke-Poe2DbFetchSingleSkillPage -Context $Context -Locale $locale -Slug $pageKey
                    }
                    "areas" {
                        if ($group -eq "areas-sections") {
                            $ok = Invoke-Poe2DbFetchSingleAreaSectionPage -Context $Context -Locale $locale -SectionSlug $pageKey
                        } else {
                            $ok = Invoke-Poe2DbFetchSingleAreaMapPage -Context $Context -Locale $locale -MapSlug $pageKey
                        }
                    }
                    "item-bases" {
                        $ok = Invoke-Poe2DbFetchSingleItemBaseCategoryPage -Context $Context -Locale $locale -CategorySlug $pageKey
                    }
                    "modifiers" {
                        $ok = Invoke-Poe2DbFetchSingleModifierCategoryPage -Context $Context -Locale $locale -CategorySlug $pageKey
                    }
                }
                if (-not $ok) {
                    Write-Verbose "Repair did not complete: $group/$locale/$pageKey"
                }
            } catch {
                $url = Build-Poe2DbUrl -Locale $locale -Slug $pageKey
                Add-Poe2DbFetchError `
                    -Context $Context `
                    -Domain $domain `
                    -Locale $locale `
                    -SourceUrl $url `
                    -Message "Auto-repair failed: $($_.Exception.Message)" `
                    -ErrorKind fetch
            }
        }

        Update-Poe2DbAreasMapPageUnion -Context $Context
    }

    $Context.PageCoverageGaps = @(Get-Poe2DbLocalePageGaps -Context $Context)
    $Context.PageCoverageExtras = @(Get-Poe2DbLocalePageExtraKeys -Context $Context)
}

function Test-Poe2DbLocalePageParity {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if ($Context.SmokeTest -or $Context.RetryFailed) {
        return
    }

    Update-Poe2DbAreasMapPageUnion -Context $Context
    $Context.PageCoverageGaps = @(Get-Poe2DbLocalePageGaps -Context $Context)
    $Context.PageCoverageExtras = @(Get-Poe2DbLocalePageExtraKeys -Context $Context)
}

function Get-Poe2DbPlannedArtifactRelativePaths {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $paths = New-Object System.Collections.Generic.HashSet[string]

    foreach ($locale in @($Context.Locales)) {
        if ($Context.Plans.skills) {
            $skillPlan = @($Context.Plans.skills) | Where-Object { [string]$_.locale -eq $locale } | Select-Object -First 1
            if ($null -ne $skillPlan) {
                if (-not $Context.SmokeTest) {
                    foreach ($indexPlan in @($skillPlan.indexPlans)) {
                        if ($null -ne $indexPlan.indexRelativePath -and [string]$indexPlan.indexRelativePath -ne "") {
                            [void]$paths.Add([string]$indexPlan.indexRelativePath)
                        }
                    }
                }
                foreach ($slug in @($skillPlan.slugs)) {
                    if ([string]$slug -ne "") {
                        [void]$paths.Add("skills/pages/$slug.$locale.json")
                    }
                }
            }
        }

        if ($Context.Plans.areas) {
            $areaPlan = @($Context.Plans.areas) | Where-Object { [string]$_.locale -eq $locale } | Select-Object -First 1
            if ($null -ne $areaPlan) {
                if ($null -ne $areaPlan.sectionIndexRelativePath -and [string]$areaPlan.sectionIndexRelativePath -ne "") {
                    [void]$paths.Add([string]$areaPlan.sectionIndexRelativePath)
                }
                foreach ($sectionSlug in @($areaPlan.targetSections)) {
                    if ([string]$sectionSlug -ne "") {
                        [void]$paths.Add("areas/sections/$sectionSlug.$locale.json")
                    }
                }
                $mapSlugs = @()
                if ($Context.SmokeTest) {
                    $mapSlugs = @($areaPlan.targetMapSlugs)
                } elseif ($Context.PageKeyUnions -and $Context.PageKeyUnions.ContainsKey("areas-pages")) {
                    $mapSlugs = @($Context.PageKeyUnions["areas-pages"])
                }
                foreach ($mapSlug in @($mapSlugs)) {
                    if ([string]$mapSlug -ne "") {
                        [void]$paths.Add("areas/pages/$mapSlug.$locale.json")
                    }
                }
            }
        }

        if ($Context.Plans["item-bases"]) {
            $itemPlan = @($Context.Plans["item-bases"]) | Where-Object { [string]$_.locale -eq $locale } | Select-Object -First 1
            if ($null -ne $itemPlan) {
                foreach ($category in @($itemPlan.categories)) {
                    $slug = [string]$category.slug
                    if ($slug -ne "") {
                        [void]$paths.Add("item-bases/categories/$slug.$locale.json")
                    }
                }
            }
        }

        if ($Context.Plans.modifiers) {
            $modifierPlan = @($Context.Plans.modifiers) | Where-Object { [string]$_.locale -eq $locale } | Select-Object -First 1
            if ($null -ne $modifierPlan) {
                if (-not $Context.SmokeTest -and $null -ne $modifierPlan.indexRelativePath -and [string]$modifierPlan.indexRelativePath -ne "") {
                    [void]$paths.Add([string]$modifierPlan.indexRelativePath)
                }
                foreach ($category in @($modifierPlan.categories)) {
                    $slug = [string]$category.category_slug
                    if ($slug -ne "") {
                        [void]$paths.Add("modifiers/categories/$slug.$locale.json")
                    }
                }
            }
        }
    }

    return @($paths | Sort-Object)
}

function Sync-Poe2DbFetchProgressFromDisk {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    if ($Context.RetryFailed) {
        return $null
    }

    $paths = @(Get-Poe2DbPlannedArtifactRelativePaths -Context $Context)
    if ($paths.Count -eq 0) {
        return $null
    }

    $Context.DiscoveredTotal = $paths.Count
    $seeded = New-Object System.Collections.Generic.HashSet[string]
    $complete = 0
    foreach ($relativePath in $paths) {
        if (Test-Poe2DbArtifactComplete -StagingDir $Context.StagingDir -RelativePath $relativePath) {
            $complete++
            [void]$seeded.Add($relativePath)
        }
    }

    $Context.CompletedCount = $complete
    $Context.ProgressSeededPaths = $seeded
    if ($Context.SkippedCount -eq 0 -and $complete -gt 0) {
        $Context.SkippedCount = $complete
    }

    return [ordered]@{
        total     = $paths.Count
        complete  = $complete
        remaining = [Math]::Max(0, $paths.Count - $complete)
    }
}

function Initialize-Poe2DbIncrementalProgress {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $stats = Sync-Poe2DbFetchProgressFromDisk -Context $Context
    if ($null -eq $stats) {
        return
    }

    Update-Poe2DbFetchStatus `
        -Context $Context `
        -State "running" `
        -Phase "discover" `
        -Message "已有 $($stats.complete) / $($stats.total) 项完成，待抓取 $($stats.remaining) 项"
    Update-Poe2DbFetchProgress -Context $Context -ForceFlush
}

function Merge-Poe2DbAllDiscoveryUnions {
    param(
        [Parameter(Mandatory = $true)]$Context
    )

    $selected = @($Context.SelectedDomains)
    if ($selected -contains "skills") {
        Merge-Poe2DbSkillsDiscoveryUnion -Context $Context
    }
    if ($selected -contains "areas") {
        Merge-Poe2DbAreasDiscoveryUnion -Context $Context
    }
    if ($selected -contains "item-bases") {
        Merge-Poe2DbItemBasesDiscoveryUnion -Context $Context
    }
    if ($selected -contains "modifiers") {
        Merge-Poe2DbModifiersDiscoveryUnion -Context $Context
    }
}
