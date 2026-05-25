#!/usr/bin/env node
/**
 * Replace legacy v1 area names in data/areas.json with poe2db catalog zh-TW names.
 * Also updates hint/townHint/defaultHint when they contain the legacy name.
 *
 * Usage: node scripts/normalize_areas_v1_catalog_names.mjs [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const areasPath = path.join(repoRoot, "data", "areas.json");

/** Legacy v1 zh-TW name → catalog zh-TW display name (poe2db section tables). */
const V1_TO_CATALOG_ZH_TW = {
  凱斯堡: "凱斯城",
  戴斯: "戴斯哈",
  瑪特蘭水庫: "瑪特蘭水道",
  科佩克神廟: "科佩克神殿",
  阿戈爾: "阿戈拉",
  凱吉: "凱吉灣",
  瓦卡帕努峽谷: "瓦卡帕努島",
  伯勞鳥之巢: "伯勞鳥之島",
  亡者之巢: "亡者之殿",
  焦土農田: "火噬農地",
  瑟爾之石: "瑟雷之石",
  狼堡: "狼之要塞",
  霍爾頓莊園: "霍爾登宅第",
  卡莉渡口: "卡里交匯道",
  卡哈塔之池: "卡塔爾之塘",
  塞卡莉聖所: "塞爾卡里庇護所",
  加萊之門: "賈萊關口",
  奇瑪爾水庫: "奇瑪水源地",
  奇瑪爾: "奇瑪",
  冰川池塘: "冰川湖泊",
  刻蝕峽谷: "蝕刻溪谷",
};

const REPLACEMENT_KEYS = Object.keys(V1_TO_CATALOG_ZH_TW).sort(
  (a, b) => b.length - a.length,
);

function replaceLegacyNamesInText(text) {
  let out = String(text ?? "");
  for (const legacy of REPLACEMENT_KEYS) {
    out = out.split(legacy).join(V1_TO_CATALOG_ZH_TW[legacy]);
  }
  return out;
}

function normalizeAreas(areas) {
  let nameReplacements = 0;
  let hintReplacements = 0;

  for (const section of areas.sections ?? []) {
    if (section.town?.name && V1_TO_CATALOG_ZH_TW[section.town.name]) {
      section.town.name = V1_TO_CATALOG_ZH_TW[section.town.name];
      nameReplacements += 1;
    }
    if (section.town?.defaultHint) {
      const next = replaceLegacyNamesInText(section.town.defaultHint);
      if (next !== section.town.defaultHint) {
        section.town.defaultHint = next;
        hintReplacements += 1;
      }
    }

    for (const map of section.maps ?? []) {
      if (map.name && V1_TO_CATALOG_ZH_TW[map.name]) {
        map.name = V1_TO_CATALOG_ZH_TW[map.name];
        nameReplacements += 1;
      }
      for (const field of ["hint", "townHint"]) {
        if (!map[field]) {
          continue;
        }
        const next = replaceLegacyNamesInText(map[field]);
        if (next !== map[field]) {
          map[field] = next;
          hintReplacements += 1;
        }
      }
    }
  }

  return { nameReplacements, hintReplacements };
}

const dryRun = process.argv.includes("--dry-run");
const areas = JSON.parse(fs.readFileSync(areasPath, "utf8").replace(/^\uFEFF/, ""));
const stats = normalizeAreas(areas);

process.stderr.write(
  `name fields updated: ${stats.nameReplacements}; hint fields updated: ${stats.hintReplacements}\n`,
);

if (!dryRun) {
  fs.writeFileSync(areasPath, `${JSON.stringify(areas, null, 2)}\n`, "utf8");
  process.stderr.write(`Wrote ${path.relative(repoRoot, areasPath)}\n`);
}
