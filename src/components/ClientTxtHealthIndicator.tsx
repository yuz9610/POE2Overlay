import { useTranslation } from "react-i18next";
import type { ClientTxtHealthViewModel } from "../app/watcherStatusView";

interface Props {
  health: ClientTxtHealthViewModel;
  onOpenDiagnostics?: () => void;
}

export function ClientTxtHealthIndicator({ health, onOpenDiagnostics }: Props) {
  const { t } = useTranslation();
  const label = health.isStale
    ? t("watcher.health.stale.label")
    : t(`watcher.health.${health.state}.label`);
  const action = health.isStale
    ? t("watcher.health.stale.action")
    : t(`watcher.health.${health.state}.action`);
  const tooltip = `${label} — ${action}`;

  if (health.isActionRequired && onOpenDiagnostics) {
    return (
      <button
        type="button"
        className={`client-txt-health client-txt-health--${health.level} client-txt-health--actionable`}
        onClick={onOpenDiagnostics}
        title={tooltip}
        aria-label={t("watcher.indicatorClickHint", { label })}
      >
        <span className="client-txt-health__dot" aria-hidden="true" />
      </button>
    );
  }

  return (
    <span
      className={`client-txt-health client-txt-health--${health.level}`}
      title={tooltip}
      aria-label={label}
    >
      <span className="client-txt-health__dot" aria-hidden="true" />
    </span>
  );
}
