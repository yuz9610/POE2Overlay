import type { GemReminderConfig } from "../types";

interface Props {
  config: GemReminderConfig;
  onDismiss: (skillLevel: number) => void;
}

export function GemReminderView({ config, onDismiss }: Props) {
  const dismissTitle = `不再提醒 ${config.skillLevel} 級技能寶石`;

  return (
    <div
      className="reminder-banner reminder-banner--gem"
      role="status"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">技能寶石</span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">{config.message}</span>
      </div>
      <button
        type="button"
        className="reminder-banner__dismiss"
        onClick={() => onDismiss(config.skillLevel)}
        title={dismissTitle}
        aria-label={dismissTitle}
      >
        ×
      </button>
    </div>
  );
}
