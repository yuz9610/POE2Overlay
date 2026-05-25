import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadCandidateNormalized } from "./diff/load-candidate-normalized.mjs";
import { applyItemBasesImport } from "./import/convert-item-bases.mjs";
import { applyModifiersImport } from "./import/convert-modifiers.mjs";
import { applySkillsImport } from "./import/convert-skills.mjs";
import { reportAreasImport } from "./import/merge-areas.mjs";
import {
  nowIso,
  readJsonFile,
  resolveDomains,
  resolveLocales,
  writeJsonFile,
} from "./poe2db_catalog_util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

const IMPORT_REPORT_FILE = "import-report.json";
const IMPORT_STATUS_FILE = "import-status.json";
const DIFF_REPORT_FILE = "diff-report.json";
const VALIDATION_SUMMARY_FILE = "validation-summary.json";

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
    confirmWarnings: false,
    force: false,
    normalizedDir: path.join(repoRoot, "data", "stage", "clean"),
    diffDir: path.join(repoRoot, "data", "stage", "diff"),
    outputDir: path.join(repoRoot, "data", "stage", "publish"),
    domains: [],
    locales: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--smoke") {
      options.smoke = true;
    } else if (arg === "--confirm-warnings") {
      options.confirmWarnings = true;
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--normalized-dir" && argv[i + 1]) {
      options.normalizedDir = path.resolve(argv[++i]);
    } else if (arg === "--diff-dir" && argv[i + 1]) {
      options.diffDir = path.resolve(argv[++i]);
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
    options.normalizedDir = path.join(repoRoot, "data", "stage", "clean-smoke");
    options.diffDir = path.join(repoRoot, "data", "stage", "diff-smoke");
    options.outputDir = path.join(repoRoot, "data", "stage", "publish-smoke");
  }
  return options;
}

function writeImportStatus(outputDir, patch) {
  const statusPath = path.join(outputDir, IMPORT_STATUS_FILE);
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
    importGate: "",
    warningCount: 0,
    errorCount: 0,
    confirmWarnings: false,
    forceImport: false,
  };
  if (fs.existsSync(statusPath)) {
    current = { ...current, ...JSON.parse(fs.readFileSync(statusPath, "utf8")) };
  }
  const next = { ...current, ...patch, updatedAt: nowIso() };
  writeJsonFile(statusPath, next);
  return next;
}

function assertImportGates(options, validationSummary, diffReport) {
  if (options.force) {
    return diffReport?.totals?.warningCount ?? 0;
  }
  return diffReport?.totals?.warningCount ?? validationSummary?.totals?.warningCount ?? 0;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const mode = options.smoke ? "smoke" : "full";
  const domains = resolveDomains(options.domains);
  const locales = resolveLocales(options.locales);
  const startedAt = nowIso();

  fs.mkdirSync(options.outputDir, { recursive: true });

  writeImportStatus(options.outputDir, {
    state: "running",
    mode,
    phase: "init",
    message: "Starting catalog import",
    startedAt,
    selectedDomains: domains,
    selectedLocales: locales,
    localeCount: locales.length,
    confirmWarnings: options.confirmWarnings,
    forceImport: options.force,
  });

  try {
    const validationPath = path.join(options.normalizedDir, VALIDATION_SUMMARY_FILE);
    const diffPath = path.join(options.diffDir, DIFF_REPORT_FILE);
    if (!fs.existsSync(options.normalizedDir)) {
      throw new Error(`Normalized directory not found: ${options.normalizedDir}`);
    }
    const validationSummary = fs.existsSync(validationPath)
      ? readJsonFile(validationPath)
      : null;
    const diffReport = fs.existsSync(diffPath) ? readJsonFile(diffPath) : null;
    const warningCount = assertImportGates(options, validationSummary, diffReport);
    const importGate = options.force ? "forced" : "candidate";
    const validationState = options.force
      ? (validationSummary?.state ?? "skipped")
      : (validationSummary?.state ?? "missing");

    writeImportStatus(options.outputDir, {
      phase: "load",
      message: "Loading normalized catalog",
      importGate,
      warningCount,
    });

    const stagingRoot = path.join(options.outputDir, "staging-json");
    fs.mkdirSync(stagingRoot, { recursive: true });
    const importOptions = {
      smoke: options.smoke,
      dbOnly: true,
      stagingRoot,
      locales,
      force: options.force,
    };

    const candidate = loadCandidateNormalized(options.normalizedDir, { smoke: options.smoke });
    const domainResults = {};

    if (domains.includes("skills")) {
      writeImportStatus(options.outputDir, {
        phase: "import-skills",
        message: "Writing staging skill gem JSON",
      });
      domainResults.skills = applySkillsImport(repoRoot, candidate.skills, importOptions);
    }

    if (domains.includes("item-bases")) {
      writeImportStatus(options.outputDir, {
        phase: "import-item-bases",
        message: "Writing staging item base JSON",
      });
      domainResults["item-bases"] = applyItemBasesImport(repoRoot, candidate.itemBases, importOptions);
    }

    if (domains.includes("modifiers")) {
      writeImportStatus(options.outputDir, {
        phase: "import-modifiers",
        message: "Writing staging modifier JSON",
      });
      domainResults.modifiers = applyModifiersImport(repoRoot, candidate.modifiers, importOptions);
    }

    if (domains.includes("areas")) {
      writeImportStatus(options.outputDir, {
        phase: "import-areas",
        message: "Matching areas against areas.json",
      });
      domainResults.areas = reportAreasImport(repoRoot, candidate.areas);
    }

    const report = {
      schemaVersion: 1,
      generatedAt: nowIso(),
      mode,
      smoke: options.smoke,
      confirmWarnings: options.confirmWarnings,
      forceImport: options.force,
      importGate,
      validationState,
      diffReport: diffReport
        ? path.relative(repoRoot, diffPath).replaceAll("\\", "/")
        : null,
      normalizedDir: path.relative(repoRoot, options.normalizedDir).replaceAll("\\", "/"),
      selectedDomains: domains,
      selectedLocales: locales,
      localeCount: locales.length,
      warningCount,
      domains: domainResults,
      dbOnly: true,
      legacyJsonUpdated: false,
      stagingJsonDir: path.relative(repoRoot, stagingRoot).replaceAll("\\", "/"),
      jsonWritten: false,
      dbReimportPending: true,
      catalogDbPath: "data/stage/catalog.db",
    };

    writeJsonFile(path.join(options.outputDir, IMPORT_REPORT_FILE), report);
    writeImportStatus(options.outputDir, {
      state: "running",
      phase: "awaiting-db-reimport",
      message: options.smoke
        ? "Staging JSON ready; waiting for data/stage/catalog.db candidate generation"
        : "Staging JSON ready; waiting for data/stage/catalog.db candidate generation",
      importGate,
      warningCount,
      errorCount: 0,
    });

    process.stdout.write(`Import report written to: ${options.outputDir}\n`);
    process.stdout.write(`Domains: ${domains.join(", ")}\n`);
    if (options.force) {
      process.stdout.write("Force import: validation/diff gates skipped\n");
    }
    process.stdout.write(`Diff warnings acknowledged: ${options.confirmWarnings}\n`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeImportStatus(options.outputDir, {
      state: "failed",
      phase: "error",
      message,
      importGate: "blocked",
      errorCount: 1,
    });
    console.error(message);
    process.exit(1);
  }
}

main();
