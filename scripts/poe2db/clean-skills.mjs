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
} from "../poe2db_catalog_util.mjs";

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

export function cleanSkills(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const pagesDir = path.join(stagingDir, "skills", "pages");
  const gemsBySlug = new Map();

  for (const filePath of listFilesRecursive(pagesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const parsed = parseSkillPageArtifact(filePath);
    if (!parsed) {
      continue;
    }
    const { slug, locale, row } = parsed;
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
  }

  for (const gem of gemsBySlug.values()) {
    gem.cutLevel = pickFirstLocaleField(gem.rawByLocale, "cut_level", ["zh-TW", "en", "zh-CN"]);
    gem.tags = pickTagKeywords(gem.rawByLocale);
  }

  const gems = [...gemsBySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
  return { gems };
}
