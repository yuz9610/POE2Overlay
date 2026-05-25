import path from "node:path";
import {
  SMOKE_SKILL_SLUGS,
  buildPoe2DbUrl,
  emptyLocalizedText,
  listFilesRecursive,
  localeEnabled,
  mapGemClassToResource,
  readJsonFile,
  setLocalizedValue,
  LOCALES,
} from "./poe2db_catalog_util.mjs";

function pickFirstLocaleField(rawByLocale, field, localeOrder) {
  for (const locale of localeOrder) {
    const row = rawByLocale[locale];
    if (!row) {
      continue;
    }
    const value = row[field];
    if (value != null && value !== "") {
      return value;
    }
  }
  return null;
}

function pickTagKeywords(rawByLocale) {
  for (const locale of ["en", "zh-TW", "zh-CN"]) {
    const keywords = rawByLocale[locale]?.tag_keywords;
    if (Array.isArray(keywords) && keywords.length > 0) {
      return keywords;
    }
  }
  return [];
}

function pickLocalizedText(rawByLocale, field, locale) {
  return rawByLocale[locale]?.[field] ?? "";
}

function mergeRequirementValue(current, incoming) {
  const next = Number(incoming ?? 0);
  return next > 0 ? next : current;
}

function parseSkillPageArtifact(filePath) {
  const base = path.basename(filePath, ".json");
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return null;
  }
  const slug = base.slice(0, dot);
  const locale = base.slice(dot + 1);
  const json = readJsonFile(filePath);
  const row = json.rows?.[0];
  if (!row) {
    return null;
  }
  return { slug, locale, row, meta: json.meta ?? {} };
}

function gemClassPriority(gemClass) {
  const value = String(gemClass ?? "").toLowerCase();
  if (value.includes("spirit")) {
    return 4;
  }
  if (value.includes("lineage")) {
    return 3;
  }
  if (value.includes("support")) {
    return 2;
  }
  return 1;
}

function loadSkillIndexMeta(stagingDir, locales) {
  const indexesDir = path.join(stagingDir, "skills", "indexes");
  const bySlugLocale = new Map();
  for (const filePath of listFilesRecursive(indexesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const base = path.basename(filePath, ".json");
    const dot = base.lastIndexOf(".");
    if (dot <= 0) {
      continue;
    }
    const locale = base.slice(dot + 1);
    if (!localeEnabled(locale, locales)) {
      continue;
    }
    const json = readJsonFile(filePath);
    for (const row of json.rows ?? []) {
      const slug = row.slug;
      if (!slug) {
        continue;
      }
      const key = `${slug}|${locale}`;
      const current = bySlugLocale.get(key);
      if (!current || gemClassPriority(row.gem_class) > gemClassPriority(current.gem_class)) {
        bySlugLocale.set(key, row);
      }
    }
  }
  return bySlugLocale;
}

export function cleanSkills(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const pagesDir = path.join(stagingDir, "skills", "pages");
  const gemsBySlug = new Map();
  const indexMeta = loadSkillIndexMeta(stagingDir, locales);

  for (const filePath of listFilesRecursive(pagesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const parsed = parseSkillPageArtifact(filePath);
    if (!parsed) {
      continue;
    }
    const { slug, locale } = parsed;
    const row = { ...parsed.row, ...(indexMeta.get(`${slug}|${locale}`) ?? {}) };
    if (!localeEnabled(locale, locales)) {
      continue;
    }
    if (smoke && !SMOKE_SKILL_SLUGS.includes(slug)) {
      continue;
    }

    let gem = gemsBySlug.get(slug);
    if (!gem) {
      gem = {
        resource: mapGemClassToResource(row.gem_class),
        slug,
        sourceIds: {
          poe2dbSlug: slug,
        },
        displayName: emptyLocalizedText("zh-TW"),
        source: {
          sourceLocale: "zh-TW",
          source: "poe2db",
          sourceUrl: buildPoe2DbUrl("zh-TW", slug),
          sourcePage: slug,
        },
        requirements: {
          strength: row.support_required_strength ?? 0,
          dexterity: row.support_required_dexterity ?? 0,
          intelligence: row.support_required_intelligence ?? 0,
        },
        reservationSpirit: row.reservation_spirit ?? 0,
        extraReservationSpirit: row.extra_reservation_spirit ?? 0,
        cutLevel: null,
        tags: [],
        rawByLocale: {},
      };
      gemsBySlug.set(slug, gem);
    }

    setLocalizedValue(gem.displayName, locale, row.name ?? row.displayName ?? "");
    gem.rawByLocale[locale] = row;
    const gemId = row.poe2dbGemId ?? row.gem_id ?? "";
    const baseType = row.poe2dbBaseType ?? row.base_type ?? "";
    if (gemId) {
      gem.sourceIds.poe2dbGemId = gemId;
    }
    if (baseType) {
      gem.sourceIds.poe2dbBaseType = baseType;
    }
    const resource = mapGemClassToResource(row.gem_class);
    if (resource) {
      gem.resource = resource;
    }
    if (row.reservation_spirit != null) {
      gem.reservationSpirit = row.reservation_spirit;
    }
    if (row.extra_reservation_spirit != null) {
      gem.extraReservationSpirit = row.extra_reservation_spirit;
    }
    gem.requirements.strength = mergeRequirementValue(
      gem.requirements.strength,
      row.support_required_strength,
    );
    gem.requirements.dexterity = mergeRequirementValue(
      gem.requirements.dexterity,
      row.support_required_dexterity,
    );
    gem.requirements.intelligence = mergeRequirementValue(
      gem.requirements.intelligence,
      row.support_required_intelligence,
    );
  }

  for (const gem of gemsBySlug.values()) {
    gem.cutLevel = pickFirstLocaleField(gem.rawByLocale, "cut_level", ["zh-TW", "en", "zh-CN"]);
    gem.tags = pickTagKeywords(gem.rawByLocale);
    gem.rawTags = emptyLocalizedText("zh-TW");
    gem.supportRequirement = emptyLocalizedText("zh-TW");
    for (const locale of LOCALES) {
      setLocalizedValue(gem.rawTags, locale, pickLocalizedText(gem.rawByLocale, "raw_tags", locale));
      setLocalizedValue(
        gem.supportRequirement,
        locale,
        pickLocalizedText(gem.rawByLocale, "support_requirement_text", locale),
      );
    }
  }

  const gems = [...gemsBySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
  return { gems };
}
