import type { FlaskReminderConfig } from "../types";

interface Props {
  config: FlaskReminderConfig;
  onDismiss: (level: number) => void;
}

export function FlaskReminderView({ config, onDismiss }: Props) {
  const dismissTitle = `不再提醒 Lv ${config.level} 藥劑`;

  return (
    <div
      className="reminder-banner reminder-banner--flask"
      role="status"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">Lv {config.level} 藥劑更換</span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          生命 <strong>{config.lifeFlask}</strong>
        </span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          魔力 <strong>{config.manaFlask}</strong>
        </span>
      </div>
      <button
        type="button"
        className="reminder-banner__dismiss"
        onClick={() => onDismiss(config.level)}
        title={dismissTitle}
        aria-label={dismissTitle}
      >
        ×
      </button>
    </div>
  );
}
