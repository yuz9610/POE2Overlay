import fs from "node:fs";
import path from "node:path";
import {
  SMOKE_ITEM_BASE_CATEGORIES,
  buildPoe2DbUrl,
  emptyLocalizedText,
  listFilesRecursive,
  localeEnabled,
  readJsonFile,
  setLocalizedValue,
  LOCALES,
} from "../poe2db_catalog_util.mjs";

function parseCategoryArtifact(filePath) {
  const base = path.basename(filePath, ".json");
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return null;
  }
  const categorySlug = base.slice(0, dot);
  const locale = base.slice(dot + 1);
  const json = readJsonFile(filePath);
  return { categorySlug, locale, rows: json.rows ?? [], meta: json.meta ?? {} };
}

export function cleanItemBases(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const categoriesDir = path.join(stagingDir, "item-bases", "categories");
  const basesByCategory = new Map();

  for (const filePath of listFilesRecursive(categoriesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const parsed = parseCategoryArtifact(filePath);
    if (!parsed) {
      continue;
    }
    const { categorySlug, locale, rows } = parsed;
    if (!localeEnabled(locale, locales)) {
      continue;
    }
    if (smoke && !SMOKE_ITEM_BASE_CATEGORIES.includes(categorySlug)) {
      continue;
    }

    if (!basesByCategory.has(categorySlug)) {
      basesByCategory.set(categorySlug, new Map());
    }
    const basesById = basesByCategory.get(categorySlug);

    for (const row of rows) {
      const itemSlug = row.item_slug ?? row.poe2dbItemSlug ?? "";
      if (!itemSlug) {
        continue;
      }

      let base = basesById.get(itemSlug);
      if (!base) {
        base = {
          id: itemSlug,
          sourceIds: {
            poe2dbItemSlug: itemSlug,
            poe2dbCategorySlug: categorySlug,
          },
          displayName: emptyLocalizedText("zh-TW"),
          groupName: emptyLocalizedText("zh-TW"),
          category: emptyLocalizedText("zh-TW"),
          categorySlug,
          requirements: {
            level: row.requirement_level ?? 0,
            strength: row.requirement_strength ?? 0,
            dexterity: row.requirement_dexterity ?? 0,
            intelligence: row.requirement_intelligence ?? 0,
          },
          source: {
            sourceLocale: "zh-TW",
            source: "poe2db",
            sourceUrl: buildPoe2DbUrl("zh-TW", categorySlug),
            sourcePage: categorySlug,
          },
        };
        basesById.set(itemSlug, base);
      }

      setLocalizedValue(base.displayName, locale, row.name ?? "");
      setLocalizedValue(base.groupName, locale, row.group ?? "");
      setLocalizedValue(base.category, locale, row.category ?? categorySlug);
      if (row.category_slug) {
        base.categorySlug = row.category_slug;
        base.sourceIds.poe2dbCategorySlug = row.category_slug;
      }
    }
  }

  const filesByCategory = {};
  const allBases = [];

  for (const [categorySlug, basesById] of [...basesByCategory.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const bases = [...basesById.values()].sort((a, b) => a.id.localeCompare(b.id));
    filesByCategory[categorySlug] = bases;
    allBases.push(...bases);
  }

  return { filesByCategory, bases: allBases };
}

export function writeItemBaseCategoryFiles(outputDir, filesByCategory) {
  const written = [];
  for (const [categorySlug, bases] of Object.entries(filesByCategory)) {
    const filePath = path.join(outputDir, "item-bases", `${categorySlug}.json`);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const text = `${JSON.stringify(bases, null, 2)}\n`;
    fs.writeFileSync(filePath, text, "utf8");
    written.push(`item-bases/${categorySlug}.json`);
  }
  return written;
}
