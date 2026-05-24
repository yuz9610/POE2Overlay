import fs from "node:fs";
import path from "node:path";
import {
  LOCALES,
  POE2DB_AREA_SECTION_SLUGS,
  SMOKE_AREA_SECTION_SLUGS,
  SMOKE_AREA_SLUGS,
  buildPoe2DbUrl,
  emptyLocalizedText,
  listFilesRecursive,
  localeEnabled,
  readJsonFile,
  setLocalizedValue,
} from "../poe2db_catalog_util.mjs";

function parseLocaleArtifact(filePath, idField = "slug") {
  const base = path.basename(filePath, ".json");
  const dot = base.lastIndexOf(".");
  if (dot <= 0) {
    return null;
  }
  const id = base.slice(0, dot);
  const locale = base.slice(dot + 1);
  const json = readJsonFile(filePath);
  return { id, locale, rows: json.rows ?? [], meta: json.meta ?? {} };
}

function parseAreaPageArtifact(filePath) {
  const parsed = parseLocaleArtifact(filePath);
  if (!parsed) {
    return null;
  }
  const row = parsed.rows[0];
  if (!row) {
    return null;
  }
  return { slug: parsed.id, locale: parsed.locale, row };
}

function loadPageEnrichment(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const pagesDir = path.join(stagingDir, "areas", "pages");
  const gameIdsBySlug = new Map();
  const displayBySlug = new Map();

  for (const filePath of listFilesRecursive(pagesDir)) {
    if (!filePath.endsWith(".json")) {
      continue;
    }
    const parsed = parseAreaPageArtifact(filePath);
    if (!parsed) {
      continue;
    }
    const { slug, locale, row } = parsed;
    if (!localeEnabled(locale, locales)) {
      continue;
    }
    if (smoke && !SMOKE_AREA_SLUGS.includes(slug)) {
      continue;
    }
    if (!displayBySlug.has(slug)) {
      displayBySlug.set(slug, new Map());
    }
    displayBySlug.get(slug).set(locale, row.displayName ?? row.name ?? "");
    const gameId = row.poe2dbGameId ?? row.gameId ?? "";
    if (gameId) {
      if (!gameIdsBySlug.has(slug)) {
        gameIdsBySlug.set(slug, new Map());
      }
      gameIdsBySlug.get(slug).set(locale, gameId);
    }
  }

  return { displayBySlug, gameIdsBySlug };
}

function buildMapRecord(slug, sectionSlug, order, displayBySlug, gameIdsBySlug) {
  const record = {
    id: slug,
    order,
    sourceIds: {
      poe2dbSlug: slug,
      sectionSlug,
    },
    displayName: emptyLocalizedText("zh-TW"),
    source: {
      sourceLocale: "zh-TW",
      source: "poe2db",
      sourceUrl: buildPoe2DbUrl("zh-TW", slug),
      sourcePage: slug,
    },
  };

  const names = displayBySlug.get(slug);
  if (names) {
    for (const [locale, value] of names) {
      setLocalizedValue(record.displayName, locale, value);
    }
  }

  const perLocale = gameIdsBySlug.get(slug);
  if (perLocale && perLocale.size > 0) {
    const values = [...perLocale.values()].filter(Boolean);
    const unique = [...new Set(values)];
    if (unique.length === 1) {
      record.sourceIds.poe2dbGameId = unique[0];
    } else {
      record.sourceIds.poe2dbGameIdByLocale = Object.fromEntries(perLocale);
    }
  }

  return record;
}

export function cleanAreas(stagingDir, { smoke = false, locales = LOCALES } = {}) {
  const sectionsDir = path.join(stagingDir, "areas", "sections");
  const sectionSlugs = smoke ? SMOKE_AREA_SECTION_SLUGS : POE2DB_AREA_SECTION_SLUGS;
  const { displayBySlug, gameIdsBySlug } = loadPageEnrichment(stagingDir, { smoke, locales });

  const sectionIndex = {};
  for (const locale of locales) {
    const artifact = path.join(stagingDir, "areas", `section-index.${locale}.json`);
    if (!fs.existsSync(artifact)) {
      sectionIndex[locale] = [];
      continue;
    }
    const json = readJsonFile(artifact);
    sectionIndex[locale] = (json.rows ?? [])
      .map((row) => row.slug ?? row.sourceSlug)
      .filter(Boolean);
  }

  const sections = [];
  const allMapRecords = new Map();

  for (const sectionSlug of sectionSlugs) {
    const mapsBySlug = new Map();
    let sectionDisplayName = emptyLocalizedText("zh-TW");

    for (const locale of locales) {
      const artifactPath = path.join(sectionsDir, `${sectionSlug}.${locale}.json`);
      if (!fs.existsSync(artifactPath)) {
        continue;
      }
      const json = readJsonFile(artifactPath);
      const title = json.meta?.sourcePage ?? sectionSlug;
      setLocalizedValue(sectionDisplayName, locale, title);

      for (const [index, row] of (json.rows ?? []).entries()) {
        const slug = row.slug ?? row.poe2dbSlug ?? "";
        if (!slug) {
          continue;
        }
        if (!mapsBySlug.has(slug)) {
          mapsBySlug.set(slug, {
            order: index + 1,
            tableDisplayByLocale: new Map(),
          });
        }
        const entry = mapsBySlug.get(slug);
        entry.tableDisplayByLocale.set(locale, row.displayName ?? "");
        if (!displayBySlug.has(slug)) {
          displayBySlug.set(slug, new Map());
        }
        const tableName = row.displayName ?? "";
        if (tableName) {
          displayBySlug.get(slug).set(locale, tableName);
        }
      }
    }

    if (mapsBySlug.size === 0) {
      continue;
    }

    const maps = [...mapsBySlug.entries()]
      .sort((a, b) => a[1].order - b[1].order)
      .map(([slug, meta]) => buildMapRecord(slug, sectionSlug, meta.order, displayBySlug, gameIdsBySlug));

    for (const map of maps) {
      allMapRecords.set(map.id, map);
    }

    sections.push({
      id: sectionSlug,
      displayName: sectionDisplayName,
      source: {
        sourceLocale: "zh-TW",
        source: "poe2db",
        sourceUrl: buildPoe2DbUrl("zh-TW", sectionSlug),
        sourcePage: sectionSlug,
      },
      maps,
    });
  }

  // Fallback: legacy page-only staging (no section artifacts)
  if (sections.length === 0) {
    for (const filePath of listFilesRecursive(path.join(stagingDir, "areas", "pages"))) {
      if (!filePath.endsWith(".json")) {
        continue;
      }
      const parsed = parseAreaPageArtifact(filePath);
      if (!parsed) {
        continue;
      }
      const { slug, locale, row } = parsed;
      if (smoke && !SMOKE_AREA_SLUGS.includes(slug)) {
        continue;
      }
      if (!displayBySlug.has(slug)) {
        displayBySlug.set(slug, new Map());
      }
      displayBySlug.get(slug).set(locale, row.displayName ?? row.name ?? "");
      const gameId = row.poe2dbGameId ?? "";
      if (gameId) {
        if (!gameIdsBySlug.has(slug)) {
          gameIdsBySlug.set(slug, new Map());
        }
        gameIdsBySlug.get(slug).set(locale, gameId);
      }
      if (!allMapRecords.has(slug)) {
        allMapRecords.set(slug, buildMapRecord(slug, "", 0, displayBySlug, gameIdsBySlug));
      }
    }
  }

  if (smoke) {
    for (const section of sections) {
      section.maps = section.maps.filter((map) => SMOKE_AREA_SLUGS.includes(map.id));
    }
    for (const slug of [...allMapRecords.keys()]) {
      if (!SMOKE_AREA_SLUGS.includes(slug)) {
        allMapRecords.delete(slug);
      }
    }
  }

  const mapRecords = [...allMapRecords.values()].sort((a, b) => a.id.localeCompare(b.id));
  sections.sort((a, b) => a.id.localeCompare(b.id));

  return { sections, sectionIndex, mapRecords };
}
