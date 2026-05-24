import { SMOKE_AREA_SLUGS } from "../../poe2db_catalog_util.mjs";
import {
  createChange,
  displayNameForLocale,
  localeGaps,
  localizedSnapshot,
  summarizeDomainChanges,
} from "./diff-util.mjs";

function normalizeSectionName(name) {
  const normalized = String(name ?? "")
    .trim()
    .replace(/\s+/g, "_");
  const actMatch = normalized.match(/^Act_?(\d+)$/i);
  if (actMatch) {
    return `Act_${actMatch[1]}`;
  }
  return normalized;
}

export function diffAreas(baselineAreas, candidateAreas, locales, { smoke = false } = {}) {
  const changes = [];
  const baselineMaps = baselineAreas?.maps ?? [];
  const candidateMaps = candidateAreas?.mapRecords ?? [];
  const candidateSections = candidateAreas?.sections ?? [];

  const baselineByName = new Map(baselineMaps.map((map) => [map.name, map]));
  const matchedBaselineNames = new Set();

  for (const record of candidateMaps) {
    if (smoke && !SMOKE_AREA_SLUGS.includes(record.id)) {
      continue;
    }
    const zhTwName = displayNameForLocale(record.displayName, "zh-TW");
    const baselineMap = baselineByName.get(zhTwName);
    const missingLocales = localeGaps(record.displayName, locales);

    if (!baselineMap) {
      changes.push(
        createChange({
          domain: "areas",
          kind: "added",
          severity: "info",
          code: "map_added",
          recordId: record.id,
          message: `New map slug ${record.id} (${zhTwName || "no zh-TW name"})`,
          details: { dbMapName: null, zhTwName },
        }),
      );
      continue;
    }

    matchedBaselineNames.add(baselineMap.name);
    const sectionSlug = record.sourceIds?.sectionSlug ?? "";
    const dbSectionName = baselineMap.sectionName ?? "";
    const normalizedSection = normalizeSectionName(dbSectionName);
    const normalizedCandidate = normalizeSectionName(sectionSlug);

    if (sectionSlug && normalizedSection !== normalizedCandidate) {
      changes.push(
        createChange({
          domain: "areas",
          kind: "changed",
          severity: "warning",
          code: "section_mapping_changed",
          recordId: record.id,
          message: `Map ${record.id} section mapping ${dbSectionName} -> ${sectionSlug}`,
          details: {
            dbSectionName,
            candidateSectionSlug: sectionSlug,
            before: dbSectionName,
            after: sectionSlug,
          },
        }),
      );
    } else if (sectionSlug) {
      changes.push(
        createChange({
          domain: "areas",
          kind: "changed",
          severity: "info",
          code: "map_matched",
          recordId: record.id,
          message: `Map ${record.id} matched catalog.db name ${baselineMap.name}`,
          details: { dbMapName: baselineMap.name, dbSectionName },
        }),
      );
    }

    if (missingLocales.length > 0) {
      changes.push(
        createChange({
          domain: "areas",
          kind: "changed",
          severity: "warning",
          code: "locale_gap",
          recordId: record.id,
          message: `Map ${record.id} missing locales: ${missingLocales.join(", ")}`,
          details: { missingLocales },
        }),
      );
    }
  }

  for (const baselineMap of baselineMaps) {
    if (smoke) {
      continue;
    }
    if (matchedBaselineNames.has(baselineMap.name)) {
      continue;
    }
    changes.push(
      createChange({
        domain: "areas",
        kind: "removed",
        severity: "warning",
        code: "map_removed",
        recordId: baselineMap.name,
        message: `catalog.db map ${baselineMap.name} has no normalized slug match via zh-TW displayName`,
        details: {
          dbSectionName: baselineMap.sectionName ?? "",
          dbMapName: baselineMap.name,
          baselineDisplayNames: {
            "zh-TW": baselineMap.name,
            dbSectionName: baselineMap.sectionName ?? "",
          },
          before: {
            "zh-TW": baselineMap.name,
            dbSectionName: baselineMap.sectionName ?? "",
          },
          after: null,
        },
      }),
    );
  }

  const baselineSectionNames = new Set((baselineAreas?.sections ?? []).map((section) => section.name));
  for (const section of candidateSections) {
    const matched = [...baselineSectionNames].some(
      (name) => normalizeSectionName(name) === normalizeSectionName(section.id),
    );
    if (!matched) {
      changes.push(
        createChange({
          domain: "areas",
          kind: "added",
          severity: "info",
          code: "section_added",
          recordId: section.id,
          message: `New normalized section ${section.id}`,
        }),
      );
    }
  }

  return {
    changes,
    summary: summarizeDomainChanges(changes),
    notes: [
      "Areas diff matches normalized slugs to catalog.db map names via displayName.values['zh-TW'].",
      "Hints and rewards are out of scope for I029-03 (remain in areas.json / catalog.db).",
    ],
  };
}
