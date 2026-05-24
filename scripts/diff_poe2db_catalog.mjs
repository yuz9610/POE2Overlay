#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { diffAreas } from "./poe2db/diff/diff-areas.mjs";
import { diffItemBases } from "./poe2db/diff/diff-item-bases.mjs";
import { diffModifiers } from "./poe2db/diff/diff-modifiers.mjs";
import { diffSkills } from "./poe2db/diff/diff-skills.mjs";
import { buildDiffReport } from "./poe2db/diff/build-report.mjs";
import { loadCandidateNormalized } from "./poe2db/diff/load-candidate-normalized.mjs";
import {
  nowIso,
  readJsonFile,
  resolveDomains,
  resolveLocales,
  writeJsonFile,
} from "./poe2db_catalog_util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

const DIFF_REPORT_FILE = "diff-report.json";
const DIFF_SUMMARY_FILE = "diff-summary.md";
const DIFF_STATUS_FILE = "diff-status.json";
const BASELINE_SNAPSHOT_FILE = "baseline-snapshot.json";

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
    baselineSnapshot: path.join(repoRoot, "data", "poe2db-diff", BASELINE_SNAPSHOT_FILE),
    normalizedDir: path.join(repoRoot, "data", "poe2db-normalized"),
    outputDir: path.join(repoRoot, "data", "poe2db-diff"),
    domains: [],
    locales: [],
  };
  const hasNormalizedDir = argv.includes("--normalized-dir");
  const hasOutputDir = argv.includes("--output-dir");
  const hasBaseline = argv.includes("--baseline-snapshot");
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--smoke") {
      options.smoke = true;
    } else if (arg === "--baseline-snapshot" && argv[i + 1]) {
      options.baselineSnapshot = path.resolve(argv[++i]);
    } else if (arg === "--normalized-dir" && argv[i + 1]) {
      options.normalizedDir = path.resolve(argv[++i]);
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
    if (!hasNormalizedDir) {
      options.normalizedDir = path.join(repoRoot, "data", "poe2db-test", "normalized");
    }
    if (!hasOutputDir) {
      options.outputDir = path.join(repoRoot, "data", "poe2db-test", "diff");
    }
    if (!hasBaseline) {
      options.baselineSnapshot = path.join(
        repoRoot,
        "data",
        "poe2db-test",
        "diff",
        BASELINE_SNAPSHOT_FILE,
      );
    }
  }
  return options;
}

function writeDiffStatus(outputDir, patch) {
  const statusPath = path.join(outputDir, DIFF_STATUS_FILE);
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
    errorCount: 0,
    warningCount: 0,
    infoCount: 0,
  };
  if (fs.existsSync(statusPath)) {
    current = { ...current, ...JSON.parse(fs.readFileSync(statusPath, "utf8")) };
  }
  const next = { ...current, ...patch, updatedAt: nowIso() };
  writeJsonFile(statusPath, next);
  return next;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const mode = options.smoke ? "smoke" : "full";
  const domains = resolveDomains(options.domains);
  const locales = resolveLocales(options.locales);
  const startedAt = nowIso();

  fs.mkdirSync(options.outputDir, { recursive: true });

  writeDiffStatus(options.outputDir, {
    state: "running",
    mode,
    phase: "init",
    message: "Starting catalog diff",
    startedAt,
    selectedDomains: domains,
    selectedLocales: locales,
    localeCount: locales.length,
    errorCount: 0,
    warningCount: 0,
    infoCount: 0,
  });

  try {
    if (!fs.existsSync(options.baselineSnapshot)) {
      throw new Error(`Baseline snapshot not found: ${options.baselineSnapshot}`);
    }
    if (!fs.existsSync(options.normalizedDir)) {
      throw new Error(`Normalized directory not found: ${options.normalizedDir}`);
    }

    writeDiffStatus(options.outputDir, {
      phase: "load",
      message: "Loading baseline snapshot and normalized catalog",
    });

    const baseline = readJsonFile(options.baselineSnapshot);
    const candidate = loadCandidateNormalized(options.normalizedDir, { smoke: options.smoke });
    const validationSummary = candidate.validationSummary;

    const domainChanges = {};
    const allChanges = [];

    if (domains.includes("areas")) {
      writeDiffStatus(options.outputDir, { phase: "diff-areas", message: "Diffing areas" });
      domainChanges.areas = diffAreas(baseline.domains?.areas, candidate.areas, locales, {
        smoke: options.smoke,
      });
      allChanges.push(...domainChanges.areas.changes);
    }

    if (domains.includes("skills")) {
      writeDiffStatus(options.outputDir, { phase: "diff-skills", message: "Diffing skills" });
      domainChanges.skills = diffSkills(baseline.domains?.skills, candidate.skills, locales, {
        smoke: options.smoke,
      });
      allChanges.push(...domainChanges.skills.changes);
    }

    if (domains.includes("item-bases")) {
      writeDiffStatus(options.outputDir, {
        phase: "diff-item-bases",
        message: "Diffing item bases",
      });
      domainChanges["item-bases"] = diffItemBases(
        baseline.domains?.["item-bases"],
        candidate.itemBases,
        locales,
        { smoke: options.smoke },
      );
      allChanges.push(...domainChanges["item-bases"].changes);
    }

    if (domains.includes("modifiers")) {
      writeDiffStatus(options.outputDir, {
        phase: "diff-modifiers",
        message: "Diffing modifiers",
      });
      domainChanges.modifiers = diffModifiers(
        baseline.domains?.modifiers,
        candidate.modifiers,
        locales,
        { smoke: options.smoke },
      );
      allChanges.push(...domainChanges.modifiers.changes);
    }

    writeDiffStatus(options.outputDir, {
      phase: "report",
      message: "Building diff report",
    });

    const report = buildDiffReport({
      mode,
      smoke: options.smoke,
      baselineSnapshot: path.relative(repoRoot, options.baselineSnapshot).replaceAll("\\", "/"),
      candidateDir: path.relative(repoRoot, options.normalizedDir).replaceAll("\\", "/"),
      selectedDomains: domains,
      selectedLocales: locales,
      validationSummary,
      domainChanges,
      allChanges,
    });

    writeJsonFile(path.join(options.outputDir, DIFF_REPORT_FILE), report);
    fs.writeFileSync(
      path.join(options.outputDir, DIFF_SUMMARY_FILE),
      `${report.summaryMarkdown}\n`,
      "utf8",
    );

    const finalState = report.importGate === "passed" ? "completed" : "failed";
    writeDiffStatus(options.outputDir, {
      state: finalState,
      phase: "done",
      message:
        finalState === "completed"
          ? "Catalog diff finished"
          : `Catalog diff blocked (${report.totals.errorCount} errors)`,
      importGate: report.importGate,
      errorCount: report.totals.errorCount,
      warningCount: report.totals.warningCount,
      infoCount: report.totals.infoCount,
    });

    process.stdout.write(`Diff report written to: ${options.outputDir}\n`);
    process.stdout.write(`Import gate: ${report.importGate}\n`);
    process.stdout.write(
      `Errors: ${report.totals.errorCount}, warnings: ${report.totals.warningCount}, info: ${report.totals.infoCount}\n`,
    );

    if (report.importGate !== "passed") {
      process.exit(1);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    writeDiffStatus(options.outputDir, {
      state: "failed",
      phase: "error",
      message,
      importGate: "blocked",
    });
    console.error(message);
    process.exit(1);
  }
}

main();
