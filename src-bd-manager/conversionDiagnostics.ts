import type { BuildDraftConversionDiagnostic } from "../src/types";

export type ConversionFieldSeverity = "ok" | "warn" | "error";

const OK_STATUSES = new Set(["matched", "baseMatch", "categoryHint"]);

export function isConversionOkStatus(status: string): boolean {
  return OK_STATUSES.has(status);
}

export function diagnosticSeverity(
  diagnostic: BuildDraftConversionDiagnostic,
): ConversionFieldSeverity {
  if (isConversionOkStatus(diagnostic.status)) {
    return "ok";
  }
  if (
    diagnostic.status === "lowConfidence" ||
    diagnostic.status === "sourceTypeUnresolved" ||
    diagnostic.status === "pseudoAffix"
  ) {
    return "warn";
  }
  return "error";
}

export function isOpenDiagnostic(
  diagnostic: BuildDraftConversionDiagnostic,
): boolean {
  return diagnosticSeverity(diagnostic) !== "ok";
}

export function conversionAnchorId(path: string): string {
  return `bd-conv-${path.replace(/[^a-zA-Z0-9]+/g, "-")}`;
}

export type ConversionSummaryBucket =
  | "gems"
  | "item-bases"
  | "modifiers"
  | "areas"
  | "category-slug"
  | "upgrade-target";

export function diagnosticBucket(
  diagnostic: BuildDraftConversionDiagnostic,
): ConversionSummaryBucket {
  if (diagnostic.path.endsWith(".categorySlug")) {
    return "category-slug";
  }
  if (
    diagnostic.status === "upgradeTargetUnresolved" ||
    diagnostic.path.endsWith(".upgradeByAffix")
  ) {
    return "upgrade-target";
  }
  if (diagnostic.domain === "gems") {
    return "gems";
  }
  if (diagnostic.domain === "item-bases") {
    return "item-bases";
  }
  if (diagnostic.domain === "modifiers") {
    return "modifiers";
  }
  if (diagnostic.domain === "areas") {
    return "areas";
  }
  return "modifiers";
}

export interface ConversionDomainRow {
  bucket: ConversionSummaryBucket;
  matched: number;
  lowConfidence: number;
  unmatched: number;
  warnings: number;
  openCount: number;
  items: BuildDraftConversionDiagnostic[];
}

const BUCKET_ORDER: ConversionSummaryBucket[] = [
  "gems",
  "item-bases",
  "modifiers",
  "areas",
  "category-slug",
  "upgrade-target",
];

export function buildConversionDomainRows(
  diagnostics: BuildDraftConversionDiagnostic[],
  isStillOpen?: (item: BuildDraftConversionDiagnostic) => boolean,
): ConversionDomainRow[] {
  const map = new Map<ConversionSummaryBucket, ConversionDomainRow>();

  for (const bucket of BUCKET_ORDER) {
    map.set(bucket, {
      bucket,
      matched: 0,
      lowConfidence: 0,
      unmatched: 0,
      warnings: 0,
      openCount: 0,
      items: [],
    });
  }

  for (const item of diagnostics) {
    const bucket = diagnosticBucket(item);
    const row = map.get(bucket)!;
    row.items.push(item);
    const severity = diagnosticSeverity(item);
    if (severity === "ok") {
      if (item.status === "matched") {
        row.matched += 1;
      }
      continue;
    }
    const stillOpen = !isStillOpen || isStillOpen(item);
    if (stillOpen) {
      row.openCount += 1;
      if (item.status === "lowConfidence") {
        row.lowConfidence += 1;
      } else if (item.status === "unmatched") {
        row.unmatched += 1;
      } else {
        row.warnings += 1;
      }
    }
  }

  return BUCKET_ORDER.map((bucket) => map.get(bucket)!);
}

export function countOpenConversionIssues(
  diagnostics: BuildDraftConversionDiagnostic[],
): number {
  return diagnostics.filter(isOpenDiagnostic).length;
}

export interface ConversionDiagnosticsIndex {
  byPath: Map<string, BuildDraftConversionDiagnostic>;
  byPathPrefix: BuildDraftConversionDiagnostic[];
}

export function indexConversionDiagnostics(
  diagnostics: BuildDraftConversionDiagnostic[],
): ConversionDiagnosticsIndex {
  const byPath = new Map<string, BuildDraftConversionDiagnostic>();
  for (const item of diagnostics) {
    const existing = byPath.get(item.path);
    if (!existing) {
      byPath.set(item.path, item);
      continue;
    }
    if (
      severityRank(diagnosticSeverity(item)) >
      severityRank(diagnosticSeverity(existing))
    ) {
      byPath.set(item.path, item);
    }
  }
  return {
    byPath,
    byPathPrefix: diagnostics,
  };
}

function severityRank(severity: ConversionFieldSeverity): number {
  if (severity === "error") {
    return 3;
  }
  if (severity === "warn") {
    return 2;
  }
  return 1;
}

export function worstSeverityForPrefix(
  index: ConversionDiagnosticsIndex,
  prefix: string,
  clearedPaths: ReadonlySet<string>,
): ConversionFieldSeverity | null {
  let worst: ConversionFieldSeverity | null = null;
  for (const item of index.byPathPrefix) {
    if (clearedPaths.has(item.path)) {
      continue;
    }
    if (!item.path.startsWith(prefix)) {
      continue;
    }
    const severity = diagnosticSeverity(item);
    if (severity === "ok") {
      continue;
    }
    if (!worst || severityRank(severity) > severityRank(worst)) {
      worst = severity;
    }
  }
  return worst;
}

export function severityForPath(
  index: ConversionDiagnosticsIndex,
  path: string,
  clearedPaths: ReadonlySet<string>,
): ConversionFieldSeverity | null {
  if (clearedPaths.has(path)) {
    return null;
  }
  const exact = index.byPath.get(path);
  if (exact) {
    const severity = diagnosticSeverity(exact);
    return severity === "ok" ? null : severity;
  }
  return worstSeverityForPrefix(index, path, clearedPaths);
}

export function conversionFieldClassName(
  severity: ConversionFieldSeverity | null,
): string | undefined {
  if (severity === "error") {
    return "bd-conv-field--error";
  }
  if (severity === "warn") {
    return "bd-conv-field--warn";
  }
  return undefined;
}
