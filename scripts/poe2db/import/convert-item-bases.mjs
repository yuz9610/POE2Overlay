import fs from "node:fs";
import path from "node:path";
import {
  SMOKE_ITEM_BASE_CATEGORIES,
  readJsonFile,
  writeJsonFile,
} from "../../poe2db_catalog_util.mjs";
import {
  atomicWriteJson,
  IMPORT_LOCALES,
  localeValue,
  prepareLocaleValuesForImport,
  writeLocaleCatalogDocument,
} from "./import-util.mjs";
import { resolveItemBasesOutputPath } from "./staging-paths.mjs";

function convertItemBase(base, { locales, force = false } = {}) {
  const recordId = base.id ?? base.sourceIds?.poe2dbItemSlug ?? "?";
  const localeOptions = { recordId, locales, force };
  base.displayName = prepareLocaleValuesForImport(base.displayName, {
    ...localeOptions,
    fieldLabel: "item-bases.displayName",
  });
  base.groupName = prepareLocaleValuesForImport(base.groupName, {
    ...localeOptions,
    fieldLabel: "item-bases.groupName",
  });
  base.category = prepareLocaleValuesForImport(base.category, {
    ...localeOptions,
    fieldLabel: "item-bases.category",
  });
  return {
    group: localeValue(base.groupName, "zh-TW"),
    groupName: base.groupName,
    category: localeValue(base.category, "zh-TW"),
    categoryName: base.category,
    category_slug: base.categorySlug ?? base.sourceIds?.poe2dbCategorySlug ?? "",
    name: localeValue(base.displayName, "zh-TW"),
    displayName: base.displayName,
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

function readLegacyItemBases(filePath) {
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

export function applyItemBasesImport(
  repoRoot,
  itemBases,
  { smoke = false, dbOnly = false, stagingRoot, locales = IMPORT_LOCALES, force = false } = {},
) {
  const filePath = resolveItemBasesOutputPath(repoRoot, { dbOnly, stagingRoot });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const convertOptions = { locales, force };
  const converted = (itemBases.bases ?? [])
    .map((base) => convertItemBase(base, convertOptions))
    .filter((row) => row.item_slug);
  let nextRows = converted;

  if (smoke && !dbOnly) {
    const categories = new Set(converted.map((row) => row.category_slug).filter(Boolean));
    for (const category of SMOKE_ITEM_BASE_CATEGORIES) {
      categories.add(category);
    }
    const slugs = new Set(converted.map((row) => row.item_slug));
    const existing = readLegacyItemBases(filePath);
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
  };
}
