import fs from "node:fs";
import path from "node:path";
import { SMOKE_MODIFIER_CATEGORIES, readJsonFile, writeJsonFile } from "../../poe2db_catalog_util.mjs";
import {
  atomicWriteJson,
  IMPORT_LOCALES,
  localeValue,
  prepareLocaleValuesForImport,
  writeLocaleCatalogDocument,
} from "./import-util.mjs";
import { resolveModifiersOutputPath } from "./staging-paths.mjs";

function sourceTitleForType(sourceType) {
  if (sourceType === "normal") {
    return "基礎";
  }
  return sourceType ?? "";
}

function convertModifierTier(tier, { locales, force = false } = {}) {
  const recordId = tier.familyId ?? tier.rowKey ?? "?";
  const localeOptions = { fieldLabel: "", recordId, locales, force };
  tier.modText = prepareLocaleValuesForImport(tier.modText, {
    ...localeOptions,
    fieldLabel: "modifiers.modText",
  });
  if (tier.displayName) {
    tier.displayName = prepareLocaleValuesForImport(tier.displayName, {
      ...localeOptions,
      fieldLabel: "modifiers.displayName",
    });
  }
  tier.groupName = prepareLocaleValuesForImport(tier.groupName, {
    ...localeOptions,
    fieldLabel: "modifiers.groupName",
  });
  tier.category = prepareLocaleValuesForImport(tier.category, {
    ...localeOptions,
    fieldLabel: "modifiers.category",
  });
  tier.generationType = prepareLocaleValuesForImport(tier.generationType, {
    ...localeOptions,
    fieldLabel: "modifiers.generationType",
  });

  const tags = Array.isArray(tier.tags) ? tier.tags.join(",") : String(tier.tags ?? "");
  const name = tier.displayName
    ? localeValue(tier.displayName, "zh-TW")
    : localeValue(tier.modText, "zh-TW");
  return {
    group: localeValue(tier.groupName, "zh-TW"),
    groupName: tier.groupName,
    category: localeValue(tier.category, "zh-TW"),
    categoryName: tier.category,
    category_slug: tier.sourceIds?.poe2dbCategorySlug ?? "",
    source_type: tier.sourceType ?? "",
    source_title: sourceTitleForType(tier.sourceType),
    generation_type_id: tier.generationTypeId ?? "",
    generation_type: localeValue(tier.generationType, "zh-TW"),
    generationType: tier.generationType,
    tier: tier.tier ?? "",
    tier_number: tier.tierNumber ?? 0,
    requirement_level: tier.requirementLevel ?? 0,
    name,
    displayName: tier.displayName ?? null,
    name_text: name,
    name_code: null,
    mod_code: null,
    raw_type: null,
    is_perfect: null,
    mod_text: localeValue(tier.modText, "zh-TW"),
    modText: tier.modText,
    tags,
    mod_families: tier.familyId ?? "",
    fossil_no: "",
    adds_no: null,
    spawn_no: "",
    mod_fossil_item: null,
    drop_chance: 1,
    hover: "",
    raw_name_html: name,
    raw_mod_html: "",
    source: tier.source?.sourceUrl ?? "",
  };
}

function readLegacyModifiers(filePath) {
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const parsed = readJsonFile(filePath);
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && Array.isArray(parsed.rows)) {
    return parsed.rows;
  }
  return [];
}

export function applyModifiersImport(
  repoRoot,
  modifiers,
  { smoke = false, dbOnly = false, stagingRoot, locales = IMPORT_LOCALES, force = false } = {},
) {
  const filePath = resolveModifiersOutputPath(repoRoot, { dbOnly, stagingRoot });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const convertOptions = { locales, force };
  const converted = (modifiers.tiers ?? []).map((tier) => convertModifierTier(tier, convertOptions));
  let nextRows = converted;

  if (smoke && !dbOnly) {
    const categories = new Set(converted.map((row) => row.category_slug).filter(Boolean));
    for (const category of SMOKE_MODIFIER_CATEGORIES) {
      categories.add(category);
    }
    const existing = readLegacyModifiers(filePath);
    nextRows = [...existing.filter((row) => !categories.has(row.category_slug)), ...converted];
    nextRows.sort((a, b) => {
      const category = String(a.category_slug ?? "").localeCompare(String(b.category_slug ?? ""));
      if (category !== 0) {
        return category;
      }
      return String(a.mod_families ?? "").localeCompare(String(b.mod_families ?? ""));
    });
    atomicWriteJson(filePath, nextRows, writeJsonFile);
  } else if (dbOnly) {
    writeLocaleCatalogDocument(filePath, nextRows, writeJsonFile, { locales });
  } else {
    atomicWriteJson(filePath, nextRows, writeJsonFile);
  }

  return {
    fileName: path.basename(filePath),
    rowCount: nextRows.length,
    updated: converted.length,
    familyCount: modifiers.families?.length ?? 0,
  };
}
