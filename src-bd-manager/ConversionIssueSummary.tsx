import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildDraftConversionDiagnostic } from "../src/types";
import {
  buildConversionDomainRows,
  countOpenConversionIssues,
  isOpenDiagnostic,
  type ConversionSummaryBucket,
} from "./conversionDiagnostics";
import { useConversionDiagnostics } from "./ConversionDiagnosticsContext";

interface ConversionIssueSummaryProps {
  diagnostics: BuildDraftConversionDiagnostic[];
}

export function ConversionIssueSummary({ diagnostics }: ConversionIssueSummaryProps) {
  const { t } = useTranslation();
  const ctx = useConversionDiagnostics();
  const [expanded, setExpanded] = useState(false);
  const openCount =
    ctx?.openIssueCount ?? countOpenConversionIssues(diagnostics);
  const isStillOpen = (item: BuildDraftConversionDiagnostic) =>
    ctx ? ctx.severityForPath(item.path) !== null : isOpenDiagnostic(item);

  const rows = useMemo(
    () => buildConversionDomainRows(diagnostics, isStillOpen),
    [diagnostics, ctx],
  );
  const openItems = useMemo(
    () => diagnostics.filter(isStillOpen),
    [diagnostics, ctx],
  );

  return (
    <section className="bd-conversion-summary-wrap">
      <button
        type="button"
        className={
          openCount > 0
            ? "bd-conversion-summary-toggle bd-conversion-summary-toggle--warn"
            : "bd-conversion-summary-toggle bd-conversion-summary-toggle--ok"
        }
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span>
          {openCount > 0
            ? t("draftConversion.issueToggleOpen", { count: openCount })
            : t("draftConversion.issueToggleClear")}
        </span>
        <span className="bd-conversion-summary-chevron">
          {expanded ? "▲" : "▼"}
        </span>
      </button>

      {expanded && (
        <div className="bd-conversion-summary-panel">
          <div className="bd-conversion-summary-domains">
            {rows.map((row) => (
              <ConversionDomainLine key={row.bucket} row={row} />
            ))}
          </div>
          {openItems.length > 0 && (
            <div className="bd-conversion-summary-issues">
              {openItems.map((item) => (
                <div
                  key={`${item.path}-${item.input}`}
                  className={`bd-conversion-summary-issue bd-conversion-summary-issue--${item.status}`}
                >
                  <div className="bd-conversion-summary-issue-head">
                    <strong>{t(`draftConversion.status.${item.status}`, item.status)}</strong>
                    <code>{item.path}</code>
                  </div>
                  <p>{item.input || item.message}</p>
                  {item.matchedRef && <p className="bd-conversion-summary-suggestion">{item.matchedRef}</p>}
                  <button
                    type="button"
                    className="bd-btn-secondary bd-conversion-summary-jump"
                    onClick={() => ctx?.scrollToPath(item.path)}
                  >
                    {t("draftConversion.jumpToFix")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ConversionDomainLine({
  row,
}: {
  row: ReturnType<typeof buildConversionDomainRows>[number];
}) {
  const { t } = useTranslation();
  const label = t(`draftConversion.domains.${row.bucket}`);

  if (row.openCount === 0) {
    return (
      <div className="bd-conversion-domain-line bd-conversion-domain-line--ok">
        <span className="bd-conversion-domain-name">{label}</span>
        <span className="bd-conversion-domain-status">
          ✓ {t("draftConversion.domainAllMatched")}
        </span>
      </div>
    );
  }

  const parts: string[] = [];
  if (row.lowConfidence > 0) {
    parts.push(t("draftConversion.domainLowConfidence", { count: row.lowConfidence }));
  }
  if (row.unmatched > 0) {
    parts.push(t("draftConversion.domainUnmatched", { count: row.unmatched }));
  }
  if (row.warnings > 0) {
    parts.push(t("draftConversion.domainWarnings", { count: row.warnings }));
  }

  return (
    <div className="bd-conversion-domain-line bd-conversion-domain-line--warn">
      <span className="bd-conversion-domain-name">{label}</span>
      <span className="bd-conversion-domain-status">
        ⚠ {t("draftConversion.domainIssues", { count: row.openCount })}
        {parts.length > 0 ? ` — ${parts.join("、")}` : ""}
      </span>
    </div>
  );
}

export function bucketLabelKey(bucket: ConversionSummaryBucket): string {
  return `draftConversion.domains.${bucket}`;
}
