import type { TFunction } from "i18next";
import type {
  CatalogFetchManifestSummary,
  CatalogFetchPageCoverageGap,
} from "../../src/types";
import type { PipelineDetailItem } from "./pipelineDetailTypes";

export type LocaleCoverageRow = {
  domain: string;
  expected: number;
  counts: Record<string, number>;
  gapLocales: string[];
};

export function buildLocaleCoverageMatrix(
  summaries: CatalogFetchManifestSummary[] | undefined,
  locales: string[] | undefined,
): LocaleCoverageRow[] {
  if (!summaries?.length || !locales?.length) {
    return [];
  }

  const byDomain = new Map<string, Map<string, number>>();
  for (const entry of summaries) {
    const bucket = byDomain.get(entry.domain) ?? new Map<string, number>();
    const coverageCount = entry.artifactCount || entry.rowCount;
    bucket.set(entry.locale, (bucket.get(entry.locale) ?? 0) + coverageCount);
    byDomain.set(entry.domain, bucket);
  }

  const rows: LocaleCoverageRow[] = [];
  for (const [domain, perLocale] of [...byDomain.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    const counts: Record<string, number> = {};
    let expected = 0;
    for (const locale of locales) {
      const count = perLocale.get(locale) ?? 0;
      counts[locale] = count;
      if (count > expected) {
        expected = count;
      }
    }
    if (expected <= 0) {
      continue;
    }
    const gapLocales = locales.filter((locale) => counts[locale] < expected);
    rows.push({ domain, expected, counts, gapLocales });
  }

  return rows;
}

export function pageCoverageGapItems(
  gaps: CatalogFetchPageCoverageGap[] | undefined,
  t: TFunction,
): PipelineDetailItem[] {
  return (gaps ?? []).map((gap) => ({
    id: `${gap.group}-${gap.locale}-${gap.pageKey}`,
    level: "missing",
    domain: gap.domain,
    code: "page_coverage",
    recordId: gap.relativePath,
    message: t("coverage.missingPage", { locale: gap.locale, pageKey: gap.pageKey }),
    detail: gap.group,
  }));
}

export function pageCoverageExtraItems(
  extras: CatalogFetchPageCoverageGap[] | undefined,
  t: TFunction,
): PipelineDetailItem[] {
  return (extras ?? []).map((extra) => ({
    id: `extra-${extra.group}-${extra.locale}-${extra.pageKey}`,
    level: "extra",
    domain: extra.domain,
    code: "page_coverage",
    recordId: extra.relativePath,
    message: t("coverage.extraPage", { locale: extra.locale, pageKey: extra.pageKey }),
    detail: extra.group,
  }));
}

export function localeCoverageGapItems(
  rows: LocaleCoverageRow[],
  t: TFunction,
): PipelineDetailItem[] {
  const items: PipelineDetailItem[] = [];
  for (const row of rows) {
    for (const locale of row.gapLocales) {
      items.push({
        id: `${row.domain}-${locale}-${row.counts[locale]}-${row.expected}`,
        level: "gap",
        domain: row.domain.split("-")[0],
        code: "locale_coverage",
        recordId: row.domain,
        message: t("coverage.localeMismatch", {
          locale,
          count: row.counts[locale],
          expected: row.expected,
        }),
        detail: row.domain,
      });
    }
  }
  return items;
}

export function localeCoverageGapCount(rows: LocaleCoverageRow[]): number {
  return rows.reduce((total, row) => total + row.gapLocales.length, 0);
}

export function manifestPageCoverageGapCount(
  gaps: CatalogFetchPageCoverageGap[] | undefined,
  extras: CatalogFetchPageCoverageGap[] | undefined,
): number {
  return (gaps?.length ?? 0) + (extras?.length ?? 0);
}
