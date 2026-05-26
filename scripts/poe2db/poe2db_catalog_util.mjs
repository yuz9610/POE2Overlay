import fs from "node:fs";
import path from "node:path";

export const LOCALES = ["zh-TW", "zh-CN", "en"];

export const CATALOG_DOMAIN_IDS = ["areas", "skills", "item-bases", "modifiers"];

export const LOCALE_PATHS = {
  "zh-TW": "tw",
  "zh-CN": "cn",
  en: "us",
};

export const SMOKE_AREA_SLUGS = ["The_Riverbank"];
export const SMOKE_AREA_SECTION_SLUGS = ["Act_1"];
export const SMOKE_SKILL_SLUGS = ["Boneshatter"];
export const SMOKE_ITEM_BASE_CATEGORIES = ["Claws"];
export const SMOKE_MODIFIER_CATEGORIES = ["Claws"];

/**
 * Item base category_slug values excluded from fetch and import.
 * Keep in sync with $ITEM_BASE_CATEGORY_SLUG_BLACKLIST in Fetch-ItemBases.ps1.
 */
export const ITEM_BASE_CATEGORY_SLUG_BLACKLIST = new Set([
  "Claws",
  "Daggers",
  "One_Hand_Swords",
  "One_Hand_Axes",
  "Flails",
  "Two_Hand_Swords",
  "Two_Hand_Axes",
  "Traps",
]);

/**
 * Modifier category_slug values excluded from fetch and import.
 * Keep in sync with $MODIFIER_CATEGORY_SLUG_BLACKLIST in Fetch-Modifiers.ps1.
 */
export const MODIFIER_CATEGORY_SLUG_BLACKLIST = new Set([
  // 武器
  "Claws",
  "Daggers",
  "One_Hand_Swords",
  "One_Hand_Axes",
  "Flails",
  "Two_Hand_Swords",
  "Two_Hand_Axes",
  "Traps",
  // 珠寶
  "Emerald",
  "Ruby",
  "Sapphire",
  "Time-Lost_Emerald",
  "Time-Lost_Ruby",
  "Time-Lost_Sapphire",
  // 碑牌
  "Precursor_Tablet",
  "Abyss_Precursor_Tablet",
  "Breach_Precursor_Tablet",
  "Delirium_Precursor_Tablet",
  "Expedition_Precursor_Tablet",
  "Overseer_Precursor_Tablet",
  "Ritual_Precursor_Tablet",
  // 聖物
  "Amphora_Relic",
  "Coffer_Relic",
  "Incense_Relic",
  "Seal_Relic",
  "Tapestry_Relic",
  "Urn_Relic",
  "Vase_Relic",
  // 藥劑
  "Life_Flasks",
  "Mana_Flasks",
  "Charms",
]);

/** Campaign section pages (PoB-style); Act_5/6 excluded until released. */
export const POE2DB_AREA_SECTION_SLUGS = [
  "Act_1",
  "Act_2",
  "Act_3",
  "Act_4",
  "Interlude_Curse_of_Holten",
  "Interlude_The_Stolen_Barya",
  "Interlude_Doryanis_Contingency",
];
/** Legacy Act index junk slugs (old fetch path). */
export const ACT_INDEX_JUNK_SLUGS = new Set([
  "Act",
  "Items",
  "Unique_item",
  "Reforging_Bench",
  "Gem",
  "Desecrated_Modifiers",
  "Keywords",
  "Crafting",
  "Liquid_Emotions",
  "Quest",
  "Ascendancy_class",
  "Waystones",
  "Endgame",
  "patreon",
  "Modifiers",
  "Skill_Gems",
  "Support_Gems",
  "Spirit_Gems",
  "Lineage_Supports",
]);

export function nowIso() {
  return new Date().toISOString();
}

export function readJsonFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(raw);
}

export function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const text = `${JSON.stringify(value, null, 2)}\n`;
  fs.writeFileSync(filePath, text, "utf8");
}

export function readStagingArtifact(stagingDir, relativePath) {
  const filePath = path.join(stagingDir, relativePath);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return readJsonFile(filePath);
}

export function listFilesRecursive(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

export function emptyLocalizedText(sourceLocale = "zh-TW") {
  return { sourceLocale, values: {} };
}

export function setLocalizedValue(localized, locale, value, sourceLocale = "zh-TW") {
  if (!localized.sourceLocale) {
    localized.sourceLocale = sourceLocale;
  }
  if (!localized.values) {
    localized.values = {};
  }
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (trimmed !== "") {
    localized.values[locale] = trimmed;
  }
  return localized;
}

export function buildPoe2DbUrl(locale, slug, hash = "") {
  const localePath = LOCALE_PATHS[locale] ?? "tw";
  const suffix = hash ? `#${hash.replace(/^#/, "")}` : "";
  return `https://poe2db.tw/${localePath}/${slug}${suffix}`;
}

export function isActIndexJunkSlug(slug) {
  if (!slug || typeof slug !== "string") {
    return true;
  }
  if (ACT_INDEX_JUNK_SLUGS.has(slug)) {
    return true;
  }
  if (slug.includes("/")) {
    return true;
  }
  return false;
}

export function stagingArtifactPath(domain, recordId, locale, hints = {}) {
  if (!locale) {
    return `${domain}/${recordId}`;
  }
  switch (domain) {
    case "areas":
      if (hints.artifactKind === "section-index") {
        return `areas/section-index.${locale}.json`;
      }
      if (hints.artifactKind === "section-table") {
        return `areas/sections/${recordId}.${locale}.json`;
      }
      return `areas/pages/${recordId}.${locale}.json`;
    case "skills":
      return `skills/pages/${recordId}.${locale}.json`;
    case "item-bases": {
      const category = hints.categorySlug ?? recordId;
      return `item-bases/pages/${category}.${locale}.json`;
    }
    case "modifiers": {
      const category = hints.categorySlug ?? "modifiers";
      return `modifiers/categories/${category}.${locale}.json`;
    }
    default:
      return `${domain}/${recordId}.${locale}.json`;
  }
}

export function issue(level, domain, code, message, recordId = "", meta = {}) {
  const entry = { level, domain, code, message, recordId };
  if (meta.recordPath) {
    entry.recordPath = meta.recordPath;
  }
  if (meta.sourceUrl) {
    entry.sourceUrl = meta.sourceUrl;
  }
  if (meta.sourcePage) {
    entry.sourcePage = meta.sourcePage;
  }
  return entry;
}

export function createValidationAccumulator() {
  return {
    errors: [],
    warnings: [],
    infos: [],
    add(level, domain, code, message, recordId = "", meta = {}) {
      const entry = issue(level, domain, code, message, recordId, meta);
      if (level === "error") {
        this.errors.push(entry);
      } else if (level === "warning") {
        this.warnings.push(entry);
      } else {
        this.infos.push(entry);
      }
    },
  };
}

export function mapGemClassToResource(gemClass) {
  const value = String(gemClass ?? "").toLowerCase();
  if (value.includes("spirit")) {
    return "spirit_gems";
  }
  if (value.includes("lineage")) {
    return "lineage_support_gems";
  }
  if (value.includes("support")) {
    return "support_gems";
  }
  return "skill_gems";
}

export function modifierTierRowKey(row) {
  const parts = [
    row.category_slug ?? "",
    row.source_type ?? "",
    row.generation_type_id ?? row.generation_type ?? "",
    String(row.tier_number ?? ""),
    row.mod_families ?? "",
    String(row.requirement_level ?? ""),
    String(row.spawn_no ?? "0"),
  ];
  return parts.join("|");
}

export function resolveLocales(selectedLocales) {
  if (!Array.isArray(selectedLocales) || selectedLocales.length === 0) {
    return [...LOCALES];
  }
  const out = [];
  for (const locale of selectedLocales) {
    if (typeof locale !== "string") {
      continue;
    }
    const trimmed = locale.trim();
    if (trimmed && LOCALES.includes(trimmed) && !out.includes(trimmed)) {
      out.push(trimmed);
    }
  }
  return out.length > 0 ? out : [...LOCALES];
}

export function resolveDomains(selectedDomains) {
  if (!Array.isArray(selectedDomains) || selectedDomains.length === 0) {
    return [...CATALOG_DOMAIN_IDS];
  }
  const out = [];
  for (const domain of selectedDomains) {
    if (typeof domain !== "string") {
      continue;
    }
    const trimmed = domain.trim();
    if (trimmed === "all") {
      return [...CATALOG_DOMAIN_IDS];
    }
    if (trimmed && CATALOG_DOMAIN_IDS.includes(trimmed) && !out.includes(trimmed)) {
      out.push(trimmed);
    }
  }
  return out.length > 0 ? out : [...CATALOG_DOMAIN_IDS];
}

export function localeEnabled(locale, locales) {
  return locales.includes(locale);
}
