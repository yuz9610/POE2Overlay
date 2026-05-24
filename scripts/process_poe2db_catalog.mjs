#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cleanAreas } from "./poe2db/clean-areas.mjs";
import { cleanItemBases, writeItemBaseCategoryFiles } from "./poe2db/clean-item-bases.mjs";
import { cleanModifiers } from "./poe2db/clean-modifiers.mjs";
import { cleanSkills } from "./poe2db/clean-skills.mjs";
import { validateCatalog } from "./poe2db/validate-catalog.mjs";
import {
  nowIso,
  resolveDomains,
  resolveLocales,
  writeJsonFile,
} from "./poe2db_catalog_util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const PROCESS_STATUS_FILE = "process-status.json";
const VALIDATION_SUMMARY_FILE = "validation-summary.json";
const CLEAN_MANIFEST_FILE = "clean-manifest.json";

function collectFlagValues(argv, startIndex) {
  const values = [];
  let index = startIndex + 1;
  while (index < argv.length && !argv[index].startsWith("--")) {
    values.push(argv[index]);
    index += 1;
  }
  return values;
}

function parseArgs(argv) {
  const options = {
    smoke: false,
    stagingDir: path.join(repoRoot, "data", "poe2db-staging"),
    outputDir: path.join(repoRoot, "data", "poe2db-normalized"),
    domains: [],
    locales: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--smoke") {
      options.smoke = true;
    } else if (arg === "--staging-dir" && argv[i + 1]) {
      options.stagingDir = path.resolve(argv[++i]);
    } else if (arg === "--output-dir" && argv[i + 1]) {
      options.outputDir = path.resolve(argv[++i]);
    } else if (arg === "--domains") {
      options.domains = collectFlagValues(argv, i);
      i += options.domains.length;
    } else if (arg === "--locales") {
      options.locales = collectFlagValues(argv, i);
      i += options.locales.length;
    }
  }
  if (options.smoke) {
    options.stagingDir = path.join(repoRoot, "data", "poe2db-test", "staging");
    options.outputDir = path.join(repoRoot, "data", "poe2db-test", "normalized");
  }
  return options;
}

function writeProcessStatus(outputDir, patch) {
  const statusPath = path.join(outputDir, PROCESS_STATUS_FILE);
  let current = {
    state: "idle",
    mode: "",
    phase: "",
    message: "",
    startedAt: "",
    updatedAt: "",
    selectedDomains: [],
    selectedLocales: [],
    localeCount: 0,
    errorCount: 0,
    warningCount: 0,
  };
  if (fs.existsSync(statusPath)) {
    current = { ...current, ...JSON.parse(fs.readFileSync(statusPath, "utf8")) };
  }
  const next = {
    ...current,
    ...patch,
    updatedAt: nowIso(),
  };
  writeJsonFile(statusPath, next);
  return next;
}

function logInfo(message) {
  process.stdout.write(`${message}\n`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const mode = options.smoke ? "smoke" : "full";
  const domains = resolveDomains(options.domains);
  const locales = resolveLocales(options.locales);
  const startedAt = nowIso();

  if (!fs.existsSync(options.stagingDir)) {
    console.error(`Staging directory not found: ${options.stagingDir}`);
    process.exit(1);
  }

  fs.mkdirSync(options.outputDir, { recursive: true });

  writeProcessStatus(options.outputDir, {
    state: "running",
    mode,
    phase: "init",
    message: "Starting catalog clean and validate",
    startedAt,
    selectedDomains: domains,
    selectedLocales: locales,
    localeCount: locales.length,
    errorCount: 0,
    warningCount: 0,
  });

  const cleanOptions = { smoke: options.smoke, locales };
  const cleaned = {};
  const outputs = [];
  const rowCounts = {};

  try {
    if (domains.includes("areas")) {
      writeProcessStatus(options.outputDir, {
        phase: "clean-areas",
        message: "Cleaning area records",
      });
      fs.rmSync(path.join(options.outputDir, "areas"), { recursive: true, force: true });
      const areas = cleanAreas(options.stagingDir, cleanOptions);
      const areasSectionsDir = path.join(options.outputDir, "areas", "sections");
      fs.mkdirSync(areasSectionsDir, { recursive: true });
      for (const section of areas.sections) {
        writeJsonFile(
          path.join(options.outputDir, "areas", "sections", `${section.id}.json`),
          section,
        );
      }
      writeJsonFile(path.join(options.outputDir, "areas", "section-index.json"), areas.sectionIndex);
      writeJsonFile(path.join(options.outputDir, "areas", "map-records.json"), areas.mapRecords);
      cleaned.areas = areas;
      outputs.push("areas/sections/*.json", "areas/section-index.json", "areas/map-records.json");
      rowCounts.areaSections = areas.sections.length;
      rowCounts.areaMaps = areas.mapRecords.length;
    }

    if (domains.includes("skills")) {
      writeProcessStatus(options.outputDir, {
        phase: "clean-skills",
        message: "Cleaning skill gems",
      });
      fs.rmSync(path.join(options.outputDir, "skills"), { recursive: true, force: true });
      const skills = cleanSkills(options.stagingDir, cleanOptions);
      writeJsonFile(path.join(options.outputDir, "skills", "gems.json"), skills.gems);
      cleaned.skills = skills;
      outputs.push("skills/gems.json");
      rowCounts.skills = skills.gems.length;
    }

    if (domains.includes("item-bases")) {
      writeProcessStatus(options.outputDir, {
        phase: "clean-item-bases",
        message: "Cleaning item bases",
      });
      fs.rmSync(path.join(options.outputDir, "item-bases"), { recursive: true, force: true });
      const itemBases = cleanItemBases(options.stagingDir, cleanOptions);
      const itemBaseOutputs = writeItemBaseCategoryFiles(options.outputDir, itemBases.filesByCategory);
      cleaned.itemBases = itemBases;
      outputs.push(...itemBaseOutputs);
      rowCounts.itemBaseCategories = Object.keys(itemBases.filesByCategory).length;
      rowCounts.itemBases = itemBases.bases.length;
    }

    if (domains.includes("modifiers")) {
      writeProcessStatus(options.outputDir, {
        phase: "clean-modifiers",
        message: "Cleaning modifiers",
      });
      fs.rmSync(path.join(options.outputDir, "modifiers"), { recursive: true, force: true });
      const modifiers = cleanModifiers(options.stagingDir, cleanOptions);
      writeJsonFile(path.join(options.outputDir, "modifiers", "families.json"), modifiers.families);
      writeJsonFile(path.join(options.outputDir, "modifiers", "tiers.json"), modifiers.tiers);
      cleaned.modifiers = modifiers;
      outputs.push("modifiers/families.json", "modifiers/tiers.json");
      rowCounts.modifierFamilies = modifiers.families.length;
      rowCounts.modifierTiers = modifiers.tiers.length;
    }

    writeProcessStatus(options.outputDir, {
      phase: "validate",
      message: "Validating normalized catalog",
    });
    const validationSummary = validateCatalog(cleaned, {
      smoke: options.smoke,
      domains,
      locales,
    });
    validationSummary.sourceStagingDir = path
      .relative(repoRoot, options.stagingDir)
      .replaceAll("\\", "/");
    validationSummary.normalizedDir = path.relative(repoRoot, options.outputDir).replaceAll("\\", "/");

    writeJsonFile(path.join(options.outputDir, VALIDATION_SUMMARY_FILE), validationSummary);
    writeJsonFile(path.join(options.outputDir, CLEAN_MANIFEST_FILE), {
      generatedAt: nowIso(),
      mode,
      smoke: options.smoke,
      selectedDomains: domains,
      selectedLocales: locales,
      localeCount: locales.length,
      sourceStagingDir: validationSummary.sourceStagingDir,
      normalizedDir: validationSummary.normalizedDir,
      outputs: [...outputs, VALIDATION_SUMMARY_FILE],
      rowCounts,
    });

    const finalState = validationSummary.state === "passed" ? "completed" : "failed";
    writeProcessStatus(options.outputDir, {
      state: finalState,
      phase: "done",
      message:
        finalState === "completed"
          ? "Catalog clean and validate finished"
          : `Validation failed (${validationSummary.totals.errorCount} errors)`,
      errorCount: validationSummary.totals.errorCount,
      warningCount: validationSummary.totals.warningCount,
    });

    logInfo(`Normalized catalog written to: ${options.outputDir}`);
    logInfo(`Domains: ${domains.join(", ")} · Locales: ${locales.join(", ")}`);
    logInfo(`Validation state: ${validationSummary.state}`);
    logInfo(`Errors: ${validationSummary.totals.errorCount}, warnings: ${validationSummary.totals.warningCount}`);

    if (validationSummary.totals.errorCount > 0) {
      for (const entry of validationSummary.errors.slice(0, 20)) {
        console.error(`[error] ${entry.domain} ${entry.recordId}: ${entry.message}`);
      }
      process.exit(1);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeProcessStatus(options.outputDir, {
      state: "failed",
      phase: "error",
      message,
    });
    console.error(message);
    process.exit(1);
  }
}

main();
