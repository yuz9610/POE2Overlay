import { nowIso } from "../../poe2db_catalog_util.mjs";
import { createChange } from "./diff-util.mjs";

function countBySeverity(changes) {
  return changes.reduce(
    (totals, change) => {
      if (change.severity === "error") {
        totals.errorCount += 1;
      } else if (change.severity === "warning") {
        totals.warningCount += 1;
      } else {
        totals.infoCount += 1;
      }
      return totals;
    },
    { errorCount: 0, warningCount: 0, infoCount: 0 },
  );
}

function buildSummaryMarkdown(report) {
  const lines = [
    "# Catalog diff summary",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Import gate: **${report.importGate}**`,
    `- Validation: ${report.validationState}`,
    `- Baseline: ${report.baselineSource}`,
    `- Candidate: ${report.candidateDir}`,
    `- Domains: ${report.selectedDomains.join(", ")}`,
    `- Locales: ${report.selectedLocales.join(", ")} (${report.localeCount})`,
    "",
    "## Totals",
    "",
    `- Errors: ${report.totals.errorCount}`,
    `- Warnings: ${report.totals.warningCount}`,
    `- Info: ${report.totals.infoCount}`,
    "",
  ];

  for (const [domain, domainReport] of Object.entries(report.domains)) {
    lines.push(`## ${domain}`);
    lines.push("");
    lines.push(
      `- Added ${domainReport.summary.added}, removed ${domainReport.summary.removed}, changed ${domainReport.summary.changed}, possible rename ${domainReport.summary.possibleRename}`,
    );
    lines.push(
      `- Errors ${domainReport.summary.errorCount}, warnings ${domainReport.summary.warningCount}, info ${domainReport.summary.infoCount}`,
    );
    if (domainReport.notes?.length) {
      for (const note of domainReport.notes) {
        lines.push(`- Note: ${note}`);
      }
    }
    lines.push("");
    const sample = domainReport.changes.slice(0, 10);
    if (sample.length > 0) {
      lines.push("### Sample changes");
      lines.push("");
      for (const change of sample) {
        lines.push(`- [${change.severity}] ${change.kind} ${change.recordId}: ${change.message}`);
      }
      lines.push("");
    }
  }

  if (report.blockingIssues.length > 0) {
    lines.push("## Blocking issues");
    lines.push("");
    for (const issue of report.blockingIssues) {
      lines.push(`- ${issue.message}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function buildDiffReport({
  mode,
  smoke,
  baselineSnapshot,
  candidateDir,
  selectedDomains,
  selectedLocales,
  validationSummary,
  domainChanges,
  allChanges,
}) {
  const blockingIssues = [];
  const validationState = validationSummary?.state ?? "missing";
  if (validationState !== "passed") {
    blockingIssues.push(
      createChange({
        domain: "pipeline",
        kind: "changed",
        severity: "error",
        code: "validation_failed",
        message: `validation-summary state is ${validationState}, expected passed`,
      }),
    );
    if (validationSummary?.totals?.errorCount > 0) {
      blockingIssues.push(
        createChange({
          domain: "pipeline",
          kind: "changed",
          severity: "error",
          code: "validation_errors",
          message: `validation-summary has ${validationSummary.totals.errorCount} errors`,
        }),
      );
    }
  }

  const totals = countBySeverity([...blockingIssues, ...allChanges]);
  const importGate = totals.errorCount > 0 ? "blocked" : "passed";

  const report = {
    schemaVersion: 1,
    generatedAt: nowIso(),
    mode,
    smoke,
    importGate,
    validationState,
    baselineSource: "catalog.db",
    baselineSnapshot,
    candidateDir,
    selectedDomains,
    selectedLocales,
    localeCount: selectedLocales.length,
    domains: domainChanges,
    totals,
    blockingIssues,
    changes: allChanges,
  };

  report.summaryMarkdown = buildSummaryMarkdown({
    ...report,
    domains: Object.fromEntries(
      Object.entries(domainChanges).map(([domain, value]) => [
        domain,
        { summary: value.summary, changes: value.changes, notes: value.notes ?? [] },
      ]),
    ),
  });

  return report;
}
