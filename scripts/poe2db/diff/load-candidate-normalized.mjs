import fs from "node:fs";
import path from "node:path";
import {
  SMOKE_AREA_SLUGS,
  SMOKE_ITEM_BASE_CATEGORIES,
  SMOKE_MODIFIER_CATEGORIES,
  SMOKE_SKILL_SLUGS,
  readJsonFile,
} from "../../poe2db_catalog_util.mjs";

const VALIDATION_SUMMARY_FILE = "validation-summary.json";

export function loadCandidateNormalized(normalizedDir, { smoke = false } = {}) {
  const validationPath = path.join(normalizedDir, VALIDATION_SUMMARY_FILE);
  const validationSummary = fs.existsSync(validationPath)
    ? readJsonFile(validationPath)
    : null;

  const areas = loadAreas(normalizedDir, { smoke });
  const skills = loadSkills(normalizedDir, { smoke });
  const itemBases = loadItemBases(normalizedDir, { smoke });
  const modifiers = loadModifiers(normalizedDir, { smoke });

  return {
    validationSummary,
    areas,
    skills,
    itemBases,
    modifiers,
  };
}

function loadAreas(normalizedDir, { smoke = false } = {}) {
  const sectionsDir = path.join(normalizedDir, "areas", "sections");
  const mapRecordsPath = path.join(normalizedDir, "areas", "map-records.json");
  if (!fs.existsSync(mapRecordsPath)) {
    return { sections: [], mapRecords: [], sectionIndex: {} };
  }
  let mapRecords = readJsonFile(mapRecordsPath);
  if (smoke) {
    mapRecords = mapRecords.filter((record) => SMOKE_AREA_SLUGS.includes(record.id));
  }
  const sections = [];
  if (fs.existsSync(sectionsDir)) {
    for (const fileName of fs.readdirSync(sectionsDir)) {
      if (!fileName.endsWith(".json")) {
        continue;
      }
      const section = readJsonFile(path.join(sectionsDir, fileName));
      if (smoke) {
        section.maps = (section.maps ?? []).filter((map) => SMOKE_AREA_SLUGS.includes(map.id));
      }
      sections.push(section);
    }
  }
  const sectionIndexPath = path.join(normalizedDir, "areas", "section-index.json");
  const sectionIndex = fs.existsSync(sectionIndexPath) ? readJsonFile(sectionIndexPath) : {};
  return { sections, mapRecords, sectionIndex };
}

function loadSkills(normalizedDir, { smoke = false } = {}) {
  const gemsPath = path.join(normalizedDir, "skills", "gems.json");
  if (!fs.existsSync(gemsPath)) {
    return { gems: [] };
  }
  let gems = readJsonFile(gemsPath);
  if (smoke) {
    gems = gems.filter((gem) => SMOKE_SKILL_SLUGS.includes(gem.slug));
  }
  return { gems };
}

function loadItemBases(normalizedDir, { smoke = false } = {}) {
  const dir = path.join(normalizedDir, "item-bases");
  const bases = [];
  if (!fs.existsSync(dir)) {
    return { bases, filesByCategory: {} };
  }
  for (const fileName of fs.readdirSync(dir)) {
    if (!fileName.endsWith(".json")) {
      continue;
    }
    const categorySlug = fileName.replace(/\.json$/, "");
    if (smoke && !SMOKE_ITEM_BASE_CATEGORIES.includes(categorySlug)) {
      continue;
    }
    const rows = readJsonFile(path.join(dir, fileName));
    bases.push(...rows);
  }
  if (smoke) {
    return {
      bases: bases.filter((base) => base.id === "Crude_Claw" || base.id?.includes("Claw")),
      filesByCategory: {},
    };
  }
  return { bases, filesByCategory: {} };
}

function loadModifiers(normalizedDir, { smoke = false } = {}) {
  const familiesPath = path.join(normalizedDir, "modifiers", "families.json");
  const tiersPath = path.join(normalizedDir, "modifiers", "tiers.json");
  if (!fs.existsSync(familiesPath) || !fs.existsSync(tiersPath)) {
    return { families: [], tiers: [] };
  }
  let families = readJsonFile(familiesPath);
  let tiers = readJsonFile(tiersPath);
  if (smoke) {
    tiers = tiers.filter((tier) =>
      SMOKE_MODIFIER_CATEGORIES.includes(tier.sourceIds?.poe2dbCategorySlug ?? ""),
    );
    const familyIds = new Set(tiers.map((tier) => tier.familyId));
    families = families.filter((family) => familyIds.has(family.id));
  }
  return { families, tiers };
}
