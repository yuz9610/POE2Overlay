import {
  LOCALES,
  SMOKE_AREA_SECTION_SLUGS,
  SMOKE_AREA_SLUGS,
  SMOKE_SKILL_SLUGS,
  createValidationAccumulator,
  nowIso,
  stagingArtifactPath,
  buildPoe2DbUrl,
} from "../poe2db_catalog_util.mjs";

function validationIssueMeta(source, pathHints, locale) {
  const slug = pathHints.recordId;
  return {
    recordPath: stagingArtifactPath(pathHints.domain, slug, locale, pathHints),
    sourceUrl: slug ? buildPoe2DbUrl(locale, slug) : source?.sourceUrl,
    sourcePage: source?.sourcePage ?? slug,
  };
}

function validateLocalizedText(
  acc,
  domain,
  recordId,
  field,
  localized,
  locales,
  { allowEmpty = false, source, pathHints = {} } = {},
) {
  const pathContext = { domain, recordId, ...pathHints };
  if (!localized || typeof localized !== "object") {
    acc.add(
      "error",
      domain,
      "missing_localized_field",
      `${field} missing`,
      recordId,
      validationIssueMeta(source, pathContext, localized?.sourceLocale ?? locales[0]),
    );
    return;
  }
  const sourceLocale = localized.sourceLocale;
  if (!locales.includes(sourceLocale)) {
    acc.add(
      "error",
      domain,
      "invalid_source_locale",
      `${field}.sourceLocale invalid`,
      recordId,
      validationIssueMeta(source, pathContext, sourceLocale),
    );
  }
  const values = localized.values ?? {};
  if (!allowEmpty) {
    const sourceValue = values[sourceLocale];
    if (sourceValue === undefined || sourceValue === "") {
      acc.add(
        "error",
        domain,
        "missing_source_value",
        `${field}.values[${sourceLocale}] missing`,
        recordId,
        validationIssueMeta(source, pathContext, sourceLocale),
      );
    }
  }
  for (const locale of locales) {
    if (locale === sourceLocale) {
      continue;
    }
    const value = values[locale];
    if (value === undefined || value === "") {
      acc.add(
        "warning",
        domain,
        "missing_locale",
        `${field} missing ${locale}`,
        recordId,
        validationIssueMeta(source, pathContext, locale),
      );
    }
  }
}

function checkDuplicateIds(acc, domain, records, idField = "id") {
  const seen = new Map();
  for (const record of records) {
    const id = record[idField] ?? record.slug;
    if (!id) {
      acc.add("error", domain, "missing_id", "record missing id");
      continue;
    }
    if (seen.has(id)) {
      acc.add("error", domain, "duplicate_id", `duplicate id ${id}`, id);
    } else {
      seen.set(id, true);
    }
  }
}

function checkDisplayNameCollisions(acc, domain, records, locales, idField = "id") {
  const nameToIds = new Map();
  for (const record of records) {
    const id = record[idField] ?? record.slug;
    const values = record.displayName?.values ?? {};
    for (const locale of locales) {
      const name = values[locale];
      if (!name) {
        continue;
      }
      const key = `${locale}:${name}`;
      const ids = nameToIds.get(key) ?? [];
      ids.push(id);
      nameToIds.set(key, ids);
    }
  }
  for (const [key, ids] of nameToIds) {
    const unique = [...new Set(ids)];
    if (unique.length > 1) {
      acc.add("warning", domain, "display_name_collision", `${key} maps to ${unique.join(", ")}`, unique[0]);
    }
  }
}

export function validateCatalog(cleaned, { smoke = false, domains = [], locales = LOCALES } = {}) {
  const acc = createValidationAccumulator();
  const selectedDomains = domains.length > 0 ? domains : ["areas", "skills", "item-bases", "modifiers"];
  const domainResults = {};

  if (selectedDomains.includes("areas") && cleaned.areas) {
    const { areas } = cleaned;
    checkDuplicateIds(acc, "areas", areas.sections);
    let mapCount = 0;
    for (const section of areas.sections) {
      checkDuplicateIds(acc, "areas", section.maps);
      mapCount += section.maps.length;
      for (const map of section.maps) {
        validateLocalizedText(acc, "areas", map.id, "displayName", map.displayName, locales, {
          source: map.source,
          pathHints: { artifactKind: "page" },
        });
        if (!map.source?.source) {
          acc.add("error", "areas", "missing_source", "source metadata missing", map.id, {
            recordPath: stagingArtifactPath("areas", map.id, map.source?.sourceLocale ?? locales[0], {
              artifactKind: "page",
            }),
            sourceUrl: map.source?.sourceUrl,
            sourcePage: map.source?.sourcePage ?? map.id,
          });
        }
      }
    }
    checkDisplayNameCollisions(acc, "areas", areas.mapRecords, locales);
    domainResults.areas = {
      sectionCount: areas.sections.length,
      mapCount,
      errors: acc.errors.filter((entry) => entry.domain === "areas"),
      warnings: acc.warnings.filter((entry) => entry.domain === "areas"),
    };
    acc.add("info", "areas", "row_count", `sections: ${areas.sections.length}, maps: ${mapCount}`);
  }

  if (selectedDomains.includes("skills") && cleaned.skills) {
    const { skills } = cleaned;
    checkDuplicateIds(acc, "skills", skills.gems, "slug");
    for (const gem of skills.gems) {
      validateLocalizedText(acc, "skills", gem.slug, "displayName", gem.displayName, locales, {
        source: gem.source,
      });
      if (gem.slug !== gem.sourceIds?.poe2dbSlug) {
        acc.add("error", "skills", "slug_mismatch", "slug != sourceIds.poe2dbSlug", gem.slug);
      }
    }
    domainResults.skills = {
      recordCount: skills.gems.length,
      errors: acc.errors.filter((entry) => entry.domain === "skills"),
      warnings: acc.warnings.filter((entry) => entry.domain === "skills"),
    };
    acc.add("info", "skills", "row_count", `skill gems: ${skills.gems.length}`);
  }

  if (selectedDomains.includes("item-bases") && cleaned.itemBases) {
    const { itemBases } = cleaned;
    checkDuplicateIds(acc, "item-bases", itemBases.bases);
    for (const base of itemBases.bases) {
      validateLocalizedText(acc, "item-bases", base.id, "displayName", base.displayName, locales, {
        source: base.source,
        pathHints: {
          categorySlug: base.sourceIds?.poe2dbCategorySlug ?? base.categorySlug,
        },
      });
      if (!base.sourceIds?.poe2dbItemSlug) {
        acc.add("error", "item-bases", "missing_item_slug", "poe2dbItemSlug missing", base.id);
      }
    }
    domainResults["item-bases"] = {
      recordCount: itemBases.bases.length,
      categoryCount: Object.keys(itemBases.filesByCategory ?? {}).length,
      errors: acc.errors.filter((entry) => entry.domain === "item-bases"),
      warnings: acc.warnings.filter((entry) => entry.domain === "item-bases"),
    };
    acc.add("info", "item-bases", "row_count", `item bases: ${itemBases.bases.length}`);
  }

  if (selectedDomains.includes("modifiers") && cleaned.modifiers) {
    const { modifiers } = cleaned;
    checkDuplicateIds(acc, "modifiers", modifiers.families);
    for (const family of modifiers.families) {
      if (!family.sourceIds?.poe2dbFamilyId) {
        acc.add("error", "modifiers", "missing_family_id", "poe2dbFamilyId missing", family.id);
      }
    }
    const tierKeys = new Set();
    for (const tier of modifiers.tiers) {
      if (!tier.familyId) {
        acc.add("error", "modifiers", "missing_tier_family", "tier missing familyId", tier.sourceIds?.rowKey ?? "");
      }
      const key = `${tier.familyId}|${tier.sourceIds?.rowKey ?? ""}`;
      if (tierKeys.has(key)) {
        acc.add("error", "modifiers", "duplicate_tier_key", `duplicate tier rowKey ${key}`, tier.familyId);
      }
      tierKeys.add(key);
      validateLocalizedText(acc, "modifiers", tier.familyId, "modText", tier.modText, locales, {
        allowEmpty: false,
        source: tier.source,
        pathHints: {
          categorySlug: tier.sourceIds?.poe2dbCategorySlug,
        },
      });
    }
    domainResults.modifiers = {
      familyCount: modifiers.families.length,
      tierCount: modifiers.tiers.length,
      errors: acc.errors.filter((entry) => entry.domain === "modifiers"),
      warnings: acc.warnings.filter((entry) => entry.domain === "modifiers"),
    };
    acc.add(
      "info",
      "modifiers",
      "row_count",
      `families: ${modifiers.families.length}, tiers: ${modifiers.tiers.length}`,
    );
  }

  if (smoke && cleaned.areas) {
    const { areas } = cleaned;
    const act1 = areas.sections.find((section) => section.id === "Act_1");
    if (!act1?.maps.some((map) => map.id === "The_Riverbank")) {
      acc.add("error", "areas", "smoke_missing", "smoke section Act_1 missing map The_Riverbank", "Act_1");
    }
    for (const slug of SMOKE_AREA_SLUGS) {
      if (!areas.mapRecords.some((record) => record.id === slug)) {
        acc.add("error", "areas", "smoke_missing", `smoke area missing: ${slug}`, slug);
      }
    }
  }
  if (smoke && cleaned.skills) {
    for (const slug of SMOKE_SKILL_SLUGS) {
      if (!cleaned.skills.gems.some((gem) => gem.slug === slug)) {
        acc.add("error", "skills", "smoke_missing", `smoke skill missing: ${slug}`, slug);
      }
    }
  }
  if (smoke && cleaned.itemBases) {
    if (!cleaned.itemBases.bases.some((base) => base.id === "Crude_Claw")) {
      acc.add("error", "item-bases", "smoke_missing", "smoke item base missing: Crude_Claw", "Crude_Claw");
    }
  }
  if (smoke && cleaned.modifiers) {
    if (!cleaned.modifiers.families.some((family) => family.id === "ColdDamage")) {
      acc.add("warning", "modifiers", "smoke_missing", "smoke modifier family ColdDamage not found", "ColdDamage");
    }
  }

  const errorCount = acc.errors.length;
  const warningCount = acc.warnings.length;

  return {
    schemaVersion: 1,
    generatedAt: nowIso(),
    state: errorCount > 0 ? "failed" : "passed",
    selectedDomains,
    selectedLocales: locales,
    localeCount: locales.length,
    domains: domainResults,
    totals: { errorCount, warningCount, infoCount: acc.infos.length },
    errors: acc.errors,
    warnings: acc.warnings,
    infos: acc.infos,
  };
}
