import fs from "node:fs";
import path from "node:path";
import { readJsonFile } from "../../poe2db_catalog_util.mjs";
import { localeValue } from "./import-util.mjs";

function collectMapNames(areasJson) {
  const names = new Set();
  for (const section of areasJson.sections ?? []) {
    for (const map of section.maps ?? []) {
      if (map.name) {
        names.add(map.name);
      }
    }
  }
  return names;
}

export function reportAreasImport(repoRoot, areas) {
  const areasPath = path.join(repoRoot, "data", "areas.json");
  if (!fs.existsSync(areasPath)) {
    return {
      matched: [],
      unmatched: (areas.mapRecords ?? []).map((record) => record.id),
      note: "areas.json not found; skipped merge (hints/rewards preserved only when file exists)",
    };
  }

  const areasJson = readJsonFile(areasPath);
  const existingNames = collectMapNames(areasJson);
  const matched = [];
  const unmatched = [];

  for (const record of areas.mapRecords ?? []) {
    const zhTwName = localeValue(record.displayName, "zh-TW");
    if (zhTwName && existingNames.has(zhTwName)) {
      matched.push({ slug: record.id, dbMapName: zhTwName });
    } else {
      unmatched.push({ slug: record.id, zhTwName: zhTwName || null });
    }
  }

  return {
    matched,
    unmatched,
    note: "Areas import is match-report only in I029-04; hints/rewards in areas.json are not modified.",
  };
}
