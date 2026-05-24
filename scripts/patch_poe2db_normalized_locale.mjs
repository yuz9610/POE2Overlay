#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCandidateNormalized } from "./poe2db/diff/load-candidate-normalized.mjs";
import { validateCatalog } from "./poe2db/validate-catalog.mjs";
import {
  LOCALES,
  readJsonFile,
  resolveLocales,
  setLocalizedValue,
  writeJsonFile,
} from "./poe2db_catalog_util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const VALIDATION_SUMMARY_FILE = "validation-summary.json";
const PROCESS_STATUS_FILE = "process-status.json";

function parseArgs(argv) {
  const options = {
    normalizedDir: path.join(repoRoot, "data", "poe2db-normalized"),
    domain: "",
    recordId: "",
    field: "",
    locale: "",
    value: "",
    tierRowKey: "",
    locales: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--normalized-dir" && argv[i + 1]) {
      options.normalizedDir = path.resolve(argv[++i]);
    } else if (arg === "--domain" && argv[i + 1]) {
      options.domain = argv[++i];
    } else if (arg === "--record-id" && argv[i + 1]) {
      options.recordId = argv[++i];
    } else if (arg === "--field" && argv[i + 1]) {
      options.field = argv[++i];
    } else if (arg === "--locale" && argv[i + 1]) {
      options.locale = argv[++i];
    } else if (arg === "--value" && argv[i + 1]) {
      options.value = argv[++i];
    } else if (arg === "--tier-row-key" && argv[i + 1]) {
      options.tierRowKey = argv[++i];
    } else if (arg === "--locales") {
      const values = [];
      let index = i + 1;
      while (index < argv.length && !argv[index].startsWith("--")) {
        values.push(argv[index]);
        index += 1;
      }
      options.locales = values;
      i = index - 1;
    }
  }
  return options;
}

function patchLocalizedField(localized, locale, value) {
  if (!localized || typeof localized !== "object") {
    throw new Error("record is missing localized field object");
  }
  setLocalizedValue(localized, locale, value, localized.sourceLocale ?? "zh-TW");
}

function patchSkills(normalizedDir, recordId, field, locale, value) {
  const filePath = path.join(normalizedDir, "skills", "gems.json");
  const gems = readJsonFile(filePath);
  const gem = gems.find((entry) => entry.slug === recordId);
  if (!gem) {
    throw new Error(`Skill gem not found: ${recordId}`);
  }
  if (!gem[field]) {
    gem[field] = { sourceLocale: "zh-TW", values: {} };
  }
  patchLocalizedField(gem[field], locale, value);
  writeJsonFile(filePath, gems);
  return { relativePath: "skills/gems.json", patchedCount: 1 };
}

function patchItemBases(normalizedDir, recordId, field, locale, value) {
  const dir = path.join(normalizedDir, "item-bases");
  if (!fs.existsSync(dir)) {
    throw new Error("item-bases normalized directory not found");
  }
  for (const fileName of fs.readdirSync(dir)) {
    if (!fileName.endsWith(".json")) {
      continue;
    }
    const filePath = path.join(dir, fileName);
    const rows = readJsonFile(filePath);
    const base = rows.find((entry) => entry.id === recordId);
    if (!base) {
      continue;
    }
    if (!base[field]) {
      base[field] = { sourceLocale: "zh-TW", values: {} };
    }
    patchLocalizedField(base[field], locale, value);
    writeJsonFile(filePath, rows);
    return { relativePath: path.join("item-bases", fileName).replaceAll("\\", "/"), patchedCount: 1 };
  }
  throw new Error(`Item base not found: ${recordId}`);
}

function patchAreaMap(normalizedDir, recordId, field, locale, value) {
  let patchedCount = 0;
  const mapRecordsPath = path.join(normalizedDir, "areas", "map-records.json");
  if (fs.existsSync(mapRecordsPath)) {
    const mapRecords = readJsonFile(mapRecordsPath);
    const record = mapRecords.find((entry) => entry.id === recordId);
    if (record) {
      if (!record[field]) {
        record[field] = { sourceLocale: "zh-TW", values: {} };
      }
      patchLocalizedField(record[field], locale, value);
      writeJsonFile(mapRecordsPath, mapRecords);
      patchedCount += 1;
    }
  }

  const sectionsDir = path.join(normalizedDir, "areas", "sections");
  if (fs.existsSync(sectionsDir)) {
    for (const fileName of fs.readdirSync(sectionsDir)) {
      if (!fileName.endsWith(".json")) {
        continue;
      }
      const filePath = path.join(sectionsDir, fileName);
      const section = readJsonFile(filePath);
      let changed = false;
      for (const map of section.maps ?? []) {
        if (map.id !== recordId) {
          continue;
        }
        if (!map[field]) {
          map[field] = { sourceLocale: "zh-TW", values: {} };
        }
        patchLocalizedField(map[field], locale, value);
        changed = true;
        patchedCount += 1;
      }
      if (changed) {
        writeJsonFile(filePath, section);
      }
    }
  }

  if (patchedCount === 0) {
    throw new Error(`Area map not found: ${recordId}`);
  }
  return { relativePath: "areas/map-records.json", patchedCount };
}

function patchModifierTiers(normalizedDir, recordId, field, locale, value, tierRowKey) {
  const filePath = path.join(normalizedDir, "modifiers", "tiers.json");
  const tiers = readJsonFile(filePath);
  const targets = tiers.filter((tier) => {
    if (tier.familyId !== recordId) {
      return false;
    }
    if (tierRowKey) {
      return (tier.sourceIds?.rowKey ?? "") === tierRowKey;
    }
    const current = tier[field]?.values?.[locale];
    return current === undefined || current === "";
  });
  if (targets.length === 0) {
    throw new Error(`Modifier tier not found for family ${recordId}`);
  }
  for (const tier of targets) {
    if (!tier[field]) {
      tier[field] = { sourceLocale: "zh-TW", values: {} };
    }
    patchLocalizedField(tier[field], locale, value);
  }
  writeJsonFile(filePath, tiers);
  return { relativePath: "modifiers/tiers.json", patchedCount: targets.length };
}

function patchNormalizedRecord(normalizedDir, options) {
  const { domain, recordId, field, locale, value, tierRowKey } = options;
  if (!domain || !recordId || !field || !locale) {
    throw new Error("domain, record-id, field, and locale are required");
  }
  if (!["displayName", "modText"].includes(field)) {
    throw new Error(`unsupported field: ${field}`);
  }
  if (!LOCALES.includes(locale)) {
    throw new Error(`unsupported locale: ${locale}`);
  }

  switch (domain) {
    case "skills":
      return patchSkills(normalizedDir, recordId, field, locale, value);
    case "item-bases":
      return patchItemBases(normalizedDir, recordId, field, locale, value);
    case "areas":
      return patchAreaMap(normalizedDir, recordId, field, locale, value);
    case "modifiers":
      return patchModifierTiers(normalizedDir, recordId, field, locale, value, tierRowKey);
    default:
      throw new Error(`unsupported domain: ${domain}`);
  }
}

function writeValidationSummary(normalizedDir, validationSummary) {
  validationSummary.normalizedDir = path.relative(repoRoot, normalizedDir).replaceAll("\\", "/");
  writeJsonFile(path.join(normalizedDir, VALIDATION_SUMMARY_FILE), validationSummary);

  const statusPath = path.join(normalizedDir, PROCESS_STATUS_FILE);
  let current = {
    state: "idle",
    mode: "",
    phase: "",
    message: "",
    startedAt: "",
    updatedAt: "",
    selectedDomains: validationSummary.selectedDomains ?? [],
    selectedLocales: validationSummary.selectedLocales ?? [],
    localeCount: validationSummary.localeCount ?? 0,
    errorCount: validationSummary.totals?.errorCount ?? 0,
    warningCount: validationSummary.totals?.warningCount ?? 0,
  };
  if (fs.existsSync(statusPath)) {
    current = { ...current, ...readJsonFile(statusPath) };
  }
  writeJsonFile(statusPath, {
    ...current,
    state: validationSummary.state === "passed" ? "completed" : "failed",
    phase: "validate",
    message: "Revalidated after manual locale patch",
    errorCount: validationSummary.totals?.errorCount ?? 0,
    warningCount: validationSummary.totals?.warningCount ?? 0,
    updatedAt: new Date().toISOString(),
  });
}

function revalidateNormalized(normalizedDir, locales) {
  const candidate = loadCandidateNormalized(normalizedDir, { smoke: false });
  const cleaned = {};
  if (candidate.areas?.mapRecords?.length) {
    cleaned.areas = candidate.areas;
  }
  if (candidate.skills?.gems?.length) {
    cleaned.skills = candidate.skills;
  }
  if (candidate.itemBases?.bases?.length) {
    cleaned.itemBases = candidate.itemBases;
  }
  if (candidate.modifiers?.families?.length) {
    cleaned.modifiers = candidate.modifiers;
  }

  const selectedDomains =
    candidate.validationSummary?.selectedDomains?.length > 0
      ? candidate.validationSummary.selectedDomains
      : ["areas", "skills", "item-bases", "modifiers"].filter((domain) => {
          if (domain === "areas") {
            return Boolean(cleaned.areas);
          }
          if (domain === "skills") {
            return Boolean(cleaned.skills);
          }
          if (domain === "item-bases") {
            return Boolean(cleaned.itemBases);
          }
          return Boolean(cleaned.modifiers);
        });

  const validationSummary = validateCatalog(cleaned, {
    smoke: false,
    domains: selectedDomains,
    locales,
  });
  writeValidationSummary(normalizedDir, validationSummary);
  return validationSummary;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const locales = resolveLocales(options.locales);
  if (!fs.existsSync(options.normalizedDir)) {
    console.error(JSON.stringify({ ok: false, error: "normalized directory not found" }));
    process.exit(1);
  }

  try {
    const patchResult = patchNormalizedRecord(options.normalizedDir, options);
    const validationSummary = revalidateNormalized(options.normalizedDir, locales);
    process.stdout.write(
      `${JSON.stringify({
        ok: true,
        patch: patchResult,
        validationSummary,
      })}\n`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(JSON.stringify({ ok: false, error: message }));
    process.exit(1);
  }
}

main();
