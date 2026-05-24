import path from "node:path";
import {
  SMOKE_MODIFIER_CATEGORIES,
  buildPoe2DbUrl,
  emptyLocalizedText,
  listFilesRecursive,
  localeEnabled,
  modifierTierRowKey,
  readJsonFile,
  setLocalizedValue,
  LOCALES,
} from "../poe2db_catalog_util.mjs";

function parseModifierCategoryArtifact(filePath) {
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

export function cleanModifiers(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const categoriesDir = path.join(stagingDir, "modifiers", "categories");
  const familiesById = new Map();
  const tiers = [];

  for (const filePath of listFilesRecursive(categoriesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const parsed = parseModifierCategoryArtifact(filePath);
    if (!parsed) {
      continue;
    }
    const { categorySlug, locale, rows } = parsed;
    if (!localeEnabled(locale, locales)) {
      continue;
    }
    if (smoke && !SMOKE_MODIFIER_CATEGORIES.includes(categorySlug)) {
      continue;
    }

    for (const row of rows) {
      const familyId = String(row.mod_families ?? "").trim();
      if (!familyId) {
        continue;
      }

      let family = familiesById.get(familyId);
      if (!family) {
        family = {
          id: familyId,
          sourceIds: {
            poe2dbFamilyId: familyId,
          },
          displayName: emptyLocalizedText("zh-TW"),
        };
        familiesById.set(familyId, family);
      }

      const tierName = row.name ?? row.name_text ?? "";
      if (tierName) {
        setLocalizedValue(family.displayName, locale, tierName);
      }

      const rowKey = modifierTierRowKey({ ...row, category_slug: categorySlug });
      let tier = tiers.find(
        (entry) => entry.familyId === familyId && entry.sourceIds.rowKey === rowKey,
      );
      if (!tier) {
        tier = {
          familyId,
          sourceIds: {
            poe2dbSourcePage: categorySlug,
            poe2dbCategorySlug: categorySlug,
            rowKey,
          },
          groupName: emptyLocalizedText("zh-TW"),
          category: emptyLocalizedText("zh-TW"),
          sourceType: row.source_type ?? "",
          generationType: emptyLocalizedText("zh-TW"),
          generationTypeId: row.generation_type_id ?? "",
          tier: row.tier ?? "",
          tierNumber: row.tier_number ?? 0,
          requirementLevel: row.requirement_level ?? 0,
          displayName: emptyLocalizedText("zh-TW"),
          modText: emptyLocalizedText("zh-TW"),
          tags: row.tags ? String(row.tags).split(",").map((t) => t.trim()).filter(Boolean) : [],
          source: {
            sourceLocale: "zh-TW",
            source: "poe2db",
            sourceUrl: buildPoe2DbUrl("zh-TW", categorySlug, "ModifiersCalc"),
            sourcePage: categorySlug,
          },
        };
        tiers.push(tier);
      }

      setLocalizedValue(tier.groupName, locale, row.group ?? "");
      setLocalizedValue(tier.category, locale, row.category ?? categorySlug);
      setLocalizedValue(tier.generationType, locale, row.generation_type ?? "");
      setLocalizedValue(tier.displayName, locale, tierName);
      setLocalizedValue(tier.modText, locale, row.mod_text ?? "");
    }
  }

  const families = [...familiesById.values()].sort((a, b) => a.id.localeCompare(b.id));
  tiers.sort((a, b) => {
    const byFamily = a.familyId.localeCompare(b.familyId);
    if (byFamily !== 0) {
      return byFamily;
    }
    return a.sourceIds.rowKey.localeCompare(b.sourceIds.rowKey);
  });

  return { families, tiers };
}
