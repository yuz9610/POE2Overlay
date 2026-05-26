import { useTranslation } from "react-i18next";
import type { FlaskReminderConfig } from "../types";

interface Props {
  config: FlaskReminderConfig;
  onDismiss: (level: number) => void;
}

export function FlaskReminderView({ config, onDismiss }: Props) {
  const { t } = useTranslation();
  const dismissTitle = t("reminders.flask.dismissTitle", { level: config.level });

  return (
    <div
      className="reminder-banner reminder-banner--flask"
      role="status"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">
          {t("reminders.flask.label", { level: config.level })}
        </span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          {t("reminders.flask.lifeText")} <strong>{config.lifeFlask}</strong>
        </span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          {t("reminders.flask.manaText")} <strong>{config.manaFlask}</strong>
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
