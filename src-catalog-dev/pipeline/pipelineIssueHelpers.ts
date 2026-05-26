import type { TFunction } from "i18next";
import type {
  CatalogDiffChange,
  CatalogDiffReport,
  CatalogFetchDomainId,
  CatalogFetchEvent,
  CatalogFetchManifestError,
  CatalogLocaleId,
  CatalogValidationIssue,
} from "../../src/types";
import type { PipelineDetailItem } from "./pipelineDetailTypes";

const LOCALE_PATTERN = /^(zh-TW|zh-CN|en)$/;
const FIELD_PATTERN = /^(displayName|modText)$/;

function formatRecordValue(value: unknown): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value === "string") {
    return value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return value.map((entry) => formatRecordValue(entry) ?? "").filter(Boolean).join(", ");
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, entry]) => `${key}: ${formatRecordValue(entry) ?? ""}`)
      .join(" · ");
  }
  return String(value);
}

function formatDiffComparison(
  change: CatalogDiffChange,
  t: TFunction,
): Pick<PipelineDetailItem, "before" | "after" | "detail"> {
  const details = change.details ?? {};
  if (details.before !== undefined || details.after !== undefined) {
    return {
      before: formatRecordValue(details.before),
      after: formatRecordValue(details.after),
      detail: details.missingLocales
        ? t("diff.missingLocales", {
            list: (details.missingLocales as string[]).join(", "),
          })
        : undefined,
    };
  }

  if (change.code === "section_mapping_changed") {
    return {
      before: formatRecordValue(details.dbSectionName),
      after: formatRecordValue(details.candidateSectionSlug),
    };
  }

  if (change.code === "locale_gap") {
    return {
      before: formatRecordValue(details.baselineDisplayNames),
      after: formatRecordValue(details.candidateDisplayNames),
      detail: details.missingLocales
        ? t("diff.missingLocales", {
            list: (details.missingLocales as string[]).join(", "),
          })
        : undefined,
    };
  }

  if (change.code === "map_removed" || change.code === "gem_removed" || change.code === "family_removed") {
    return {
      before: formatRecordValue(details.baselineDisplayNames ?? details.dbMapName ?? change.recordId),
      after: "—",
    };
  }

  const arrowMatch = change.message.match(/ changed (.+?) -> (.+)$/i);
  if (arrowMatch) {
    return { before: arrowMatch[1].trim(), after: arrowMatch[2].trim() };
  }

  const mappingMatch = change.message.match(/ mapping (.+?) -> (.+)$/i);
  if (mappingMatch) {
    return { before: mappingMatch[1].trim(), after: mappingMatch[2].trim() };
  }

  return {
    detail: change.kind ? `kind: ${change.kind}` : undefined,
  };
}

export function collectDiffChangesBySeverity(
  report: CatalogDiffReport | null | undefined,
  severity: CatalogDiffChange["severity"],
): CatalogDiffChange[] {
  if (!report) {
    return [];
  }

  const seen = new Set<string>();
  const combined = [...(report.blockingIssues ?? []), ...(report.changes ?? [])];
  return combined.filter((change) => {
    if (change.severity !== severity) {
      return false;
    }
    const key = `${change.domain}|${change.kind}|${change.code}|${change.recordId ?? ""}|${change.message}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function parseValidationLocaleFix(
  issue: CatalogValidationIssue,
): PipelineDetailItem["editable"] | undefined {
  if (!issue.recordId) {
    return undefined;
  }
  const domain = issue.domain as CatalogFetchDomainId;

  if (issue.code === "missing_locale") {
    const match = issue.message.match(/^(displayName|modText) missing ([\w-]+)$/);
    if (!match || !FIELD_PATTERN.test(match[1]) || !LOCALE_PATTERN.test(match[2])) {
      return undefined;
    }
    return {
      domain,
      recordId: issue.recordId,
      field: match[1] as "displayName" | "modText",
      locale: match[2] as CatalogLocaleId,
    };
  }

  if (issue.code === "missing_source_value") {
    const match = issue.message.match(/^(displayName|modText)\.values\[([\w-]+)\] missing$/);
    if (!match || !FIELD_PATTERN.test(match[1]) || !LOCALE_PATTERN.test(match[2])) {
      return undefined;
    }
    return {
      domain,
      recordId: issue.recordId,
      field: match[1] as "displayName" | "modText",
      locale: match[2] as CatalogLocaleId,
    };
  }

  return undefined;
}

export function parseDiffLocaleFix(
  change: CatalogDiffChange,
): PipelineDetailItem["editable"] | undefined {
  if (!change.recordId || change.code !== "locale_gap") {
    return undefined;
  }
  const missingLocales = change.details?.missingLocales;
  const locale =
    missingLocales?.find((entry) => LOCALE_PATTERN.test(entry)) ??
    change.message.match(/missing locales: ([\w-]+)/)?.[1];
  if (!locale || !LOCALE_PATTERN.test(locale)) {
    return undefined;
  }
  const field = change.domain === "modifiers" ? "modText" : "displayName";
  return {
    domain: change.domain as CatalogFetchDomainId,
    recordId: change.recordId,
    field,
    locale: locale as CatalogLocaleId,
  };
}

export function validationDetailItems(
  issues: CatalogValidationIssue[] | undefined,
): PipelineDetailItem[] {
  return (issues ?? []).map((issue) => ({
    id: `${issue.level}-${issue.domain}-${issue.code}-${issue.recordId ?? ""}-${issue.message}`,
    level: issue.level,
    domain: issue.domain,
    code: issue.code,
    recordId: issue.recordPath || issue.recordId,
    message: issue.message,
    url: issue.sourceUrl,
    detail: issue.sourcePage ?? issue.recordId,
    editable: parseValidationLocaleFix(issue),
  }));
}

export function diffDetailItems(
  changes: CatalogDiffChange[] | undefined,
  t: TFunction,
): PipelineDetailItem[] {
  return (changes ?? []).map((change) => {
    const comparison = formatDiffComparison(change, t);
    return {
      id: `${change.severity}-${change.domain}-${change.kind}-${change.code}-${change.recordId ?? ""}-${change.message}`,
      level: change.severity,
      domain: change.domain,
      code: change.code,
      recordId: change.recordId,
      message: change.message,
      detail: comparison.detail,
      before: comparison.before,
      after: comparison.after,
      editable: parseDiffLocaleFix(change),
    };
  });
}

export function fetchEventDetailItems(
  events: CatalogFetchEvent[],
  kind: CatalogFetchEvent["kind"],
): PipelineDetailItem[] {
  return events
    .filter((event) => event.kind === kind)
    .map((event) => ({
      id: `${event.kind}-${event.domain}-${event.locale}-${event.at}-${event.sourceUrl ?? event.relativePath ?? ""}`,
      level: event.kind,
      domain: event.domain,
      code: event.kind,
      recordId: event.relativePath || undefined,
      message: event.message || event.kind,
      url: event.sourceUrl || undefined,
      detail: event.discoveredFrom || event.relativePath || undefined,
    }));
}

export function manifestErrorDetailItems(
  errors: CatalogFetchManifestError[] | undefined,
): PipelineDetailItem[] {
  return (errors ?? []).map((error) => ({
    id: `${error.domain}-${error.locale}-${error.at}-${error.message}`,
    level: error.hard ? "hard" : error.errorKind ?? "error",
    domain: error.domain,
    code: error.errorKind,
    recordId: undefined,
    message: error.message,
    url: error.sourceUrl || undefined,
    detail: error.at,
  }));
}
