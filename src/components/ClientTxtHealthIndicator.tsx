import type { ClientTxtHealthViewModel } from "../app/watcherStatusView";

interface Props {
  health: ClientTxtHealthViewModel;
  onOpenDiagnostics?: () => void;
}

export function ClientTxtHealthIndicator({ health, onOpenDiagnostics }: Props) {
  const tooltip = `${health.label} — ${health.suggestedAction}`;

  if (health.isActionRequired && onOpenDiagnostics) {
    return (
      <button
        type="button"
        className={`client-txt-health client-txt-health--${health.level} client-txt-health--actionable`}
        onClick={onOpenDiagnostics}
        title={tooltip}
        aria-label={`${health.label}。點擊開啟設定診斷。`}
      >
        <span className="client-txt-health__dot" aria-hidden="true" />
      </button>
    );
  }

  return (
    <span
      className={`client-txt-health client-txt-health--${health.level}`}
      title={tooltip}
      aria-label={health.label}
    >
      <span className="client-txt-health__dot" aria-hidden="true" />
    </span>
  );
}
