#!/usr/bin/env node
/**
 * Migrate data/areas.json (v1) → data/areasInfo_{locale}.json.
 * Resolves map/town ids from poe2db section tables (locale display name → slug).
 * Hint/reward strings are plain text; locale is implied by the output filename.
 *
 * Usage: node scripts/migrate_areas_info.mjs [--locale zh-TW] [--output data/areasInfo_zh-TW.json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LOCALE_PATHS,
  POE2DB_AREA_SECTION_SLUGS,
  buildPoe2DbUrl,
} from "./poe2db_catalog_util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const LEGACY_SECTION_TO_ID = {
  ACT1: "Act_1",
  ACT2: "Act_2",
  ACT3: "Act_3",
  ACT4: "Act_4",
  "Interlude 1": "Interlude_Curse_of_Holten",
  "Interlude 2": "Interlude_The_Stolen_Barya",
  "Interlude 3": "Interlude_Doryanis_Contingency",
};

const SECTION_ORDER = Object.values(LEGACY_SECTION_TO_ID);

const FETCH_DELAY_MS = 250;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripHtml(html) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function readSectionAreaTable(html, localePath) {
  const tableMatch = html.match(
    /<h5 class="card-header">\s*[^<]*Area\s*\/\s*\d+[^<]*<\/h5>[\s\S]*?<tbody[^>]*>([\s\S]*?)<\/tbody>/i,
  );
  if (!tableMatch) {
    return [];
  }
  const tbody = tableMatch[1];
  const linkPattern = new RegExp(
    `<a class="WorldAreas\\s*"[^>]*href="/${localePath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/([^"#?]+)"[^>]*>([\\s\\S]*?)</a>`,
    "gi",
  );
  const rows = [];
  const seen = new Set();
  let match;
  while ((match = linkPattern.exec(tbody)) !== null) {
    const slug = stripHtml(match[1]);
    if (!slug || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    rows.push({
      slug,
      displayName: stripHtml(match[2]),
    });
  }
  return rows;
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "POE2Overlay-areas-info-migrate/1.0" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response.text();
}

async function loadCatalogLookup(locale) {
  /** @type {Map<string, string>} displayName → slug */
  const byDisplayName = new Map();

  const localePath = LOCALE_PATHS[locale];
  if (!localePath) {
    throw new Error(`Unsupported locale: ${locale}`);
  }

  for (const sectionSlug of POE2DB_AREA_SECTION_SLUGS) {
    const url = buildPoe2DbUrl(locale, sectionSlug);
    process.stderr.write(`fetch ${url}\n`);
    const html = await fetchText(url);
    await sleep(FETCH_DELAY_MS);

    for (const row of readSectionAreaTable(html, localePath)) {
      if (row.displayName) {
        byDisplayName.set(row.displayName, row.slug);
      }
    }
  }

  return { byDisplayName };
}

function textFromV1(value) {
  return String(value ?? "");
}

function slugifyPending(name) {
  return String(name)
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\w\u4e00-\u9fff-]+/g, "")
    .slice(0, 48);
}

function resolveAreaId(displayName, byDisplayName) {
  const slug = byDisplayName.get(displayName);
  if (slug) {
    return { id: slug, pending: false };
  }
  const pendingSlug = slugifyPending(displayName) || "unknown";
  return { id: `_dev_pending:${pendingSlug}`, pending: true };
}

function normalizeSeasonLabel(label) {
  if (label === "Season") {
    return "赛季奖励";
  }
  return label;
}

function rewardIdFromLabel(label, index) {
  const normalized = normalizeSeasonLabel(label);
  if (normalized === "赛季奖励") {
    return "season";
  }
  const base = slugifyPending(normalized) || `reward-${index + 1}`;
  return base.startsWith("reward-") ? base : `reward-${base}`;
}

function migrateRewards(rewards) {
  return (rewards ?? []).map((reward, index) => {
    const label = normalizeSeasonLabel(reward.label ?? "");
    const id = rewardIdFromLabel(label, index);
    const tags = label === "赛季奖励" ? ["season"] : [];
    return {
      id,
      label,
      text: textFromV1(reward.text),
      priority: reward.priority ?? "",
      ...(tags.length > 0 ? { tags } : {}),
    };
  });
}

function migrateV1(v1, catalog, locale) {
  const { byDisplayName } = catalog;
  const sections = [];

  for (const [sectionIndex, v1Section] of (v1.sections ?? []).entries()) {
    const sectionId = LEGACY_SECTION_TO_ID[v1Section.name];
    if (!sectionId) {
      throw new Error(`Unknown legacy section name: ${v1Section.name}`);
    }

    const townResolved = resolveAreaId(v1Section.town?.name ?? "", byDisplayName);
    const town = {
      id: townResolved.id,
      defaultHint: textFromV1(v1Section.town?.defaultHint),
    };

    const maps = (v1Section.maps ?? []).map((map, mapIndex) => {
      const resolved = resolveAreaId(map.name, byDisplayName);
      return {
        id: resolved.id,
        order: mapIndex + 1,
        hint: textFromV1(map.hint),
        townHint: textFromV1(map.townHint),
        rewards: migrateRewards(map.rewards),
        ...(resolved.pending ? { _migrationPending: true } : {}),
      };
    });

    sections.push({
      id: sectionId,
      order: SECTION_ORDER.indexOf(sectionId) + 1 || sectionIndex + 1,
      town,
      maps,
    });
  }

  return {
    schemaVersion: 2,
    locale,
    sections,
  };
}

function parseArgs(argv) {
  let locale = "zh-TW";
  let outputPath = "";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--locale" && argv[i + 1]) {
      locale = argv[++i];
    } else if (argv[i] === "--output" && argv[i + 1]) {
      outputPath = path.resolve(argv[++i]);
    }
  }
  if (!outputPath) {
    outputPath = path.join(repoRoot, "data", `areasInfo_${locale}.json`);
  }
  return { locale, outputPath };
}

async function main() {
  const { locale, outputPath } = parseArgs(process.argv.slice(2));
  const v1Path = path.join(repoRoot, "data", "areas.json");
  const v1 = JSON.parse(fs.readFileSync(v1Path, "utf8").replace(/^\uFEFF/, ""));

  process.stderr.write(`Loading poe2db area id lookup (${locale})…\n`);
  const catalog = await loadCatalogLookup(locale);
  const areasInfo = migrateV1(v1, catalog, locale);

  let matchedMaps = 0;
  let pendingMaps = 0;
  let matchedTowns = 0;
  let pendingTowns = 0;
  for (const section of areasInfo.sections) {
    if (section.town.id.startsWith("_dev_pending:")) {
      pendingTowns += 1;
    } else {
      matchedTowns += 1;
    }
    for (const map of section.maps) {
      if (map._migrationPending) {
        pendingMaps += 1;
        delete map._migrationPending;
      } else {
        matchedMaps += 1;
      }
    }
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(areasInfo, null, 2)}\n`, "utf8");

  process.stderr.write(
    `Wrote ${path.relative(repoRoot, outputPath)} — maps matched ${matchedMaps}, pending ${pendingMaps}; towns matched ${matchedTowns}, pending ${pendingTowns}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.stack ?? error.message ?? error}\n`);
  process.exit(1);
});
