import fs from "node:fs";
import path from "node:path";
import {
  SMOKE_ITEM_BASE_CATEGORIES,
  readJsonFile,
  writeJsonFile,
} from "../../poe2db_catalog_util.mjs";
import { atomicWriteJson, localeValue } from "./import-util.mjs";
import { resolveItemBasesOutputPath } from "./staging-paths.mjs";

function convertItemBase(base) {
  return {
    group: localeValue(base.groupName, "zh-TW"),
    category: localeValue(base.category, "zh-TW"),
    category_slug: base.categorySlug ?? base.sourceIds?.poe2dbCategorySlug ?? "",
    name: localeValue(base.displayName, "zh-TW"),
    requirement_level: base.requirements?.level ?? 0,
    requirement_strength: base.requirements?.strength ?? 0,
    requirement_dexterity: base.requirements?.dexterity ?? 0,
    requirement_intelligence: base.requirements?.intelligence ?? 0,
    attribute_code: "",
    attribute_category: "",
    item_slug: base.id ?? base.sourceIds?.poe2dbItemSlug ?? "",
    source: base.source?.sourceUrl ?? "",
  };
}

export function applyItemBasesImport(
  repoRoot,
  itemBases,
  { smoke = false, dbOnly = false, stagingRoot } = {},
) {
  const filePath = resolveItemBasesOutputPath(repoRoot, { dbOnly, stagingRoot });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const converted = (itemBases.bases ?? []).map(convertItemBase).filter((row) => row.item_slug);
  let nextRows = converted;

  if (smoke && !dbOnly) {
    const categories = new Set(converted.map((row) => row.category_slug).filter(Boolean));
    for (const category of SMOKE_ITEM_BASE_CATEGORIES) {
      categories.add(category);
    }
    const slugs = new Set(converted.map((row) => row.item_slug));
    const existing = fs.existsSync(filePath) ? readJsonFile(filePath) : [];
    nextRows = [
      ...existing.filter(
        (row) => !categories.has(row.category_slug) && !slugs.has(row.item_slug),
      ),
      ...converted,
    ];
    nextRows.sort((a, b) => {
      const category = String(a.category_slug ?? "").localeCompare(String(b.category_slug ?? ""));
      if (category !== 0) {
        return category;
      }
      return String(a.item_slug ?? "").localeCompare(String(b.item_slug ?? ""));
    });
  }

  atomicWriteJson(filePath, nextRows, writeJsonFile);
  return {
    fileName: path.basename(filePath),
    rowCount: nextRows.length,
    updated: converted.length,
  };
}
