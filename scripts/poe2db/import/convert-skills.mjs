import fs from "node:fs";
import path from "node:path";
import { mapGemClassToResource, readJsonFile, writeJsonFile } from "../poe2db_catalog_util.mjs";
import {
  atomicWriteJson,
  IMPORT_LOCALES,
  localeValue,
  prepareLocaleValuesForImport,
  writeLocaleCatalogDocument,
} from "./import-util.mjs";
import { resolveSkillsOutputDir, SKILL_RESOURCE_FILES } from "./staging-paths.mjs";

function convertSkillGem(gem, { locales, force = false } = {}) {
  gem.displayName = prepareLocaleValuesForImport(gem.displayName, {
    fieldLabel: "skills.displayName",
    recordId: gem.slug,
    locales,
    force,
  });
  gem.rawTags = prepareLocaleValuesForImport(gem.rawTags, {
    fieldLabel: "skills.rawTags",
    recordId: gem.slug,
    locales,
    force: true,
  });
  gem.supportRequirement = prepareLocaleValuesForImport(gem.supportRequirement, {
    fieldLabel: "skills.supportRequirement",
    recordId: gem.slug,
    locales,
    force: true,
  });
  const zhTw = gem.rawByLocale?.["zh-TW"] ?? {};
  return {
    gem_class: zhTw.gem_class ?? "",
    source_page: zhTw.source_page ?? gem.slug ?? "",
    slug: gem.slug ?? "",
    name: localeValue(gem.displayName, "zh-TW") || zhTw.name || "",
    displayName: gem.displayName,
    cut_level: zhTw.cut_level ?? 0,
    raw_tags: zhTw.raw_tags ?? "",
    rawTags: gem.rawTags,
    source_url: gem.source?.sourceUrl ?? zhTw.source_url ?? "",
    support_requirement_text: zhTw.support_requirement_text ?? "",
    supportRequirement: gem.supportRequirement,
    support_required_strength: gem.requirements?.strength ?? zhTw.support_required_strength ?? 0,
    support_required_dexterity: gem.requirements?.dexterity ?? zhTw.support_required_dexterity ?? 0,
    support_required_intelligence:
      gem.requirements?.intelligence ?? zhTw.support_required_intelligence ?? 0,
    reservation_text: zhTw.reservation_text ?? "",
    reservation_spirit: gem.reservationSpirit ?? zhTw.reservation_spirit ?? 0,
    extra_reservation_text: zhTw.extra_reservation_text ?? "",
    extra_reservation_spirit: zhTw.extra_reservation_spirit ?? 0,
  };
}

function readLegacyGemsDocument(skillsDir, fileName) {
  const filePath = path.join(skillsDir, fileName);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  const parsed = readJsonFile(filePath);
  if (Array.isArray(parsed)) {
    return parsed;
  }
  if (parsed && Array.isArray(parsed.rows)) {
    return parsed.rows;
  }
  return [];
}

export function applySkillsImport(
  repoRoot,
  skills,
  { smoke = false, dbOnly = false, stagingRoot, locales = IMPORT_LOCALES, force = false } = {},
) {
  const skillsDir = resolveSkillsOutputDir(repoRoot, { dbOnly, stagingRoot });
  fs.mkdirSync(skillsDir, { recursive: true });

  const convertOptions = { locales, force };
  const byResource = new Map();
  for (const gem of skills.gems ?? []) {
    const resource = gem.resource ?? mapGemClassToResource(gem.rawByLocale?.["zh-TW"]?.gem_class);
    if (!resource || !SKILL_RESOURCE_FILES[resource]) {
      continue;
    }
    if (!byResource.has(resource)) {
      byResource.set(resource, []);
    }
    byResource.get(resource).push(convertSkillGem(gem, convertOptions));
  }

  const written = [];
  const resourcesToWrite = dbOnly && !smoke
    ? Object.keys(SKILL_RESOURCE_FILES)
    : [...byResource.keys()];

  for (const resource of resourcesToWrite) {
    const fileName = SKILL_RESOURCE_FILES[resource];
    const converted = byResource.get(resource) ?? [];
    const filePath = path.join(skillsDir, fileName);
    let nextRows = converted;

    if (smoke && !dbOnly) {
      const existing = readLegacyGemsDocument(skillsDir, fileName);
      const slugs = new Set(converted.map((row) => row.slug));
      nextRows = [...existing.filter((row) => !slugs.has(row.slug)), ...converted];
      nextRows.sort((a, b) => String(a.slug ?? "").localeCompare(String(b.slug ?? "")));
      atomicWriteJson(filePath, nextRows, writeJsonFile);
    } else if (dbOnly) {
      writeLocaleCatalogDocument(filePath, nextRows, writeJsonFile, { locales });
    } else {
      atomicWriteJson(filePath, nextRows, writeJsonFile);
    }

    written.push({ resource, fileName, rowCount: nextRows.length, updated: converted.length });
  }
  return written;
}
