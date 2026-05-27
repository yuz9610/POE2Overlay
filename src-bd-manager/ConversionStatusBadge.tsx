import { useTranslation } from "react-i18next";
import { useConversionDiagnostics } from "./ConversionDiagnosticsContext";

interface ConversionStatusBadgeProps {
  path: string;
  className?: string;
}

/**
 * Inline conversion status for draft → 1.0 candidate fields (P4-B).
 * Shown only while a diagnostic is still open for `path`; cleared after the
 * user edits the field (see ConversionDiagnosticsProvider).
 */
export function ConversionStatusBadge({
  path,
  className,
}: ConversionStatusBadgeProps) {
  const { t } = useTranslation();
  const ctx = useConversionDiagnostics();
  const severity = ctx?.severityForPath(path) ?? null;
  if (!severity) {
    return null;
  }
  const label =
    severity === "error"
      ? t("draftConversion.status.unmatched")
      : t("draftConversion.status.lowConfidence");
  const symbol = severity === "error" ? "✗" : "⚠";
  return (
    <span
      className={[
        "bd-conv-status-badge",
        severity === "error"
          ? "bd-conv-status-badge--error"
          : "bd-conv-status-badge--warn",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      title={label}
      aria-label={label}
    >
      {symbol}
    </span>
  );
}
