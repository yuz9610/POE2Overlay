import fs from "node:fs";
import path from "node:path";
import {
  ITEM_BASE_CATEGORY_SLUG_BLACKLIST,
  SMOKE_ITEM_BASE_CATEGORIES,
  buildPoe2DbUrl,
  emptyLocalizedText,
  listFilesRecursive,
  localeEnabled,
  readJsonFile,
  setLocalizedValue,
  LOCALES,
} from "./poe2db_catalog_util.mjs";

const ITEM_BASE_GROUP_LABELS = {
  Claws: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Daggers: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Wands: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  One_Hand_Swords: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  One_Hand_Axes: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  One_Hand_Maces: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Sceptres: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Spears: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Flails: { en: "One-Hand Weapons", "zh-CN": "单手武器", "zh-TW": "單手武器" },
  Bows: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Staves: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Two_Hand_Swords: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Two_Hand_Axes: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Two_Hand_Maces: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Quarterstaves: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Crossbows: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Traps: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Talismans: { en: "Two-Hand Weapons", "zh-CN": "双手武器", "zh-TW": "雙手武器" },
  Quivers: { en: "Off-Hand", "zh-CN": "副手", "zh-TW": "副手" },
  Shields: { en: "Off-Hand", "zh-CN": "副手", "zh-TW": "副手" },
  Bucklers: { en: "Off-Hand", "zh-CN": "副手", "zh-TW": "副手" },
  Foci: { en: "Off-Hand", "zh-CN": "副手", "zh-TW": "副手" },
  Gloves: { en: "Armour", "zh-CN": "护甲", "zh-TW": "護甲" },
  Boots: { en: "Armour", "zh-CN": "护甲", "zh-TW": "護甲" },
  Body_Armours: { en: "Armour", "zh-CN": "护甲", "zh-TW": "護甲" },
  Helmets: { en: "Armour", "zh-CN": "护甲", "zh-TW": "護甲" },
  Rings: { en: "Jewellery", "zh-CN": "饰品", "zh-TW": "飾品" },
  Belts: { en: "Jewellery", "zh-CN": "饰品", "zh-TW": "飾品" },
  Amulets: { en: "Jewellery", "zh-CN": "饰品", "zh-TW": "飾品" },
};

const ITEM_BASE_CATEGORY_LABELS = {
  Claws: { en: "Claws", "zh-CN": "爪", "zh-TW": "爪" },
  Daggers: { en: "Daggers", "zh-CN": "匕首", "zh-TW": "匕首" },
  Wands: { en: "Wands", "zh-CN": "法杖", "zh-TW": "法杖" },
  One_Hand_Swords: { en: "One-Hand Swords", "zh-CN": "单手剑", "zh-TW": "單手劍" },
  One_Hand_Axes: { en: "One-Hand Axes", "zh-CN": "单手斧", "zh-TW": "單手斧" },
  One_Hand_Maces: { en: "One-Hand Maces", "zh-CN": "单手锤", "zh-TW": "單手錘" },
  Sceptres: { en: "Sceptres", "zh-CN": "权杖", "zh-TW": "權杖" },
  Spears: { en: "Spears", "zh-CN": "长矛", "zh-TW": "長矛" },
  Flails: { en: "Flails", "zh-CN": "连枷", "zh-TW": "連枷" },
  Bows: { en: "Bows", "zh-CN": "弓", "zh-TW": "弓" },
  Staves: { en: "Staves", "zh-CN": "长杖", "zh-TW": "長杖" },
  Two_Hand_Swords: { en: "Two-Hand Swords", "zh-CN": "双手剑", "zh-TW": "雙手劍" },
  Two_Hand_Axes: { en: "Two-Hand Axes", "zh-CN": "双手斧", "zh-TW": "雙手斧" },
  Two_Hand_Maces: { en: "Two-Hand Maces", "zh-CN": "双手锤", "zh-TW": "雙手錘" },
  Quarterstaves: { en: "Quarterstaves", "zh-CN": "细杖", "zh-TW": "細杖" },
  Crossbows: { en: "Crossbows", "zh-CN": "十字弓", "zh-TW": "十字弓" },
  Traps: { en: "Traps", "zh-CN": "陷阱", "zh-TW": "陷阱" },
  Talismans: { en: "Talismans", "zh-CN": "护符", "zh-TW": "護符" },
  Quivers: { en: "Quivers", "zh-CN": "箭袋", "zh-TW": "箭袋" },
  Shields: { en: "Shields", "zh-CN": "盾", "zh-TW": "盾" },
  Bucklers: { en: "Bucklers", "zh-CN": "圆盾", "zh-TW": "圓盾" },
  Foci: { en: "Foci", "zh-CN": "法器", "zh-TW": "法器" },
  Gloves: { en: "Gloves", "zh-CN": "手套", "zh-TW": "手套" },
  Boots: { en: "Boots", "zh-CN": "鞋子", "zh-TW": "鞋子" },
  Body_Armours: { en: "Body Armours", "zh-CN": "胸甲", "zh-TW": "胸甲" },
  Helmets: { en: "Helmets", "zh-CN": "头部", "zh-TW": "頭部" },
  Rings: { en: "Rings", "zh-CN": "戒指", "zh-TW": "戒指" },
  Belts: { en: "Belts", "zh-CN": "腰带", "zh-TW": "腰帶" },
  Amulets: { en: "Amulets", "zh-CN": "项链", "zh-TW": "項鍊" },
};

function localizedCategoryLabel(categorySlug, locale) {
  return ITEM_BASE_CATEGORY_LABELS[categorySlug]?.[locale] ?? categorySlug.replaceAll("_", " ");
}

function localizedGroupLabel(categorySlug, locale, fallback) {
  return ITEM_BASE_GROUP_LABELS[categorySlug]?.[locale] ?? fallback ?? "";
}

function mergeRequirementValue(current, incoming) {
  const next = Number(incoming ?? 0);
  return next > 0 ? next : current;
}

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
    if (ITEM_BASE_CATEGORY_SLUG_BLACKLIST.has(categorySlug)) {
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
      const recordId = `${categorySlug}|${itemSlug}`;

      let base = basesById.get(recordId);
      if (!base) {
        base = {
          id: recordId,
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
        basesById.set(recordId, base);
      }

      base.requirements.level = mergeRequirementValue(base.requirements.level, row.requirement_level);
      base.requirements.strength = mergeRequirementValue(
        base.requirements.strength,
        row.requirement_strength,
      );
      base.requirements.dexterity = mergeRequirementValue(
        base.requirements.dexterity,
        row.requirement_dexterity,
      );
      base.requirements.intelligence = mergeRequirementValue(
        base.requirements.intelligence,
        row.requirement_intelligence,
      );

      setLocalizedValue(base.displayName, locale, row.name ?? "");
      setLocalizedValue(base.groupName, locale, localizedGroupLabel(categorySlug, locale, row.group));
      setLocalizedValue(base.category, locale, localizedCategoryLabel(categorySlug, locale));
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
