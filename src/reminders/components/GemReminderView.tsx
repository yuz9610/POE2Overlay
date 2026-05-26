import { useTranslation } from "react-i18next";
import type { GemReminderConfig } from "../types";

interface Props {
  config: GemReminderConfig;
  onDismiss: (skillLevel: number) => void;
}

export function GemReminderView({ config, onDismiss }: Props) {
  const { t } = useTranslation();
  const dismissTitle = t("reminders.gem.dismissTitle", {
    level: config.skillLevel,
  });

  return (
    <div
      className="reminder-banner reminder-banner--gem"
      role="status"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">{t("reminders.gem.label")}</span>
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
