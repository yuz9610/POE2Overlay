import fs from "node:fs";
import path from "node:path";
import { SMOKE_MODIFIER_CATEGORIES, readJsonFile, writeJsonFile } from "../../poe2db_catalog_util.mjs";
import { atomicWriteJson, localeValue } from "./import-util.mjs";
import { resolveModifiersOutputPath } from "./staging-paths.mjs";

function sourceTitleForType(sourceType) {
  if (sourceType === "normal") {
    return "基礎";
  }
  return sourceType ?? "";
}

function convertModifierTier(tier) {
  const tags = Array.isArray(tier.tags) ? tier.tags.join(",") : String(tier.tags ?? "");
  const name = localeValue(tier.displayName, "zh-TW");
  return {
    group: localeValue(tier.groupName, "zh-TW"),
    category: localeValue(tier.category, "zh-TW"),
    category_slug: tier.sourceIds?.poe2dbCategorySlug ?? "",
    source_type: tier.sourceType ?? "",
    source_title: sourceTitleForType(tier.sourceType),
    generation_type_id: tier.generationTypeId ?? "",
    generation_type: localeValue(tier.generationType, "zh-TW"),
    tier: tier.tier ?? "",
    tier_number: tier.tierNumber ?? 0,
    requirement_level: tier.requirementLevel ?? 0,
    name,
    name_text: name,
    name_code: null,
    mod_code: null,
    raw_type: null,
    is_perfect: null,
    mod_text: localeValue(tier.modText, "zh-TW"),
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

export function applyModifiersImport(
  repoRoot,
  modifiers,
  { smoke = false, dbOnly = false, stagingRoot } = {},
) {
  const filePath = resolveModifiersOutputPath(repoRoot, { dbOnly, stagingRoot });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const converted = (modifiers.tiers ?? []).map(convertModifierTier);
  let nextRows = converted;

  if (smoke && !dbOnly) {
    const categories = new Set(converted.map((row) => row.category_slug).filter(Boolean));
    for (const category of SMOKE_MODIFIER_CATEGORIES) {
      categories.add(category);
    }
    const existing = fs.existsSync(filePath) ? readJsonFile(filePath) : [];
    nextRows = [...existing.filter((row) => !categories.has(row.category_slug)), ...converted];
    nextRows.sort((a, b) => {
      const category = String(a.category_slug ?? "").localeCompare(String(b.category_slug ?? ""));
      if (category !== 0) {
        return category;
      }
      return String(a.mod_families ?? "").localeCompare(String(b.mod_families ?? ""));
    });
  }

  atomicWriteJson(filePath, nextRows, writeJsonFile);
  return {
    fileName: path.basename(filePath),
    rowCount: nextRows.length,
    updated: converted.length,
    familyCount: modifiers.families?.length ?? 0,
  };
}
