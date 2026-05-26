import { useTranslation } from "react-i18next";
import { formatShortcutDisplay } from "../utils/hotkeyFormat";
import type { OverlayHotkeyStatus } from "../types";

interface Props {
  status: OverlayHotkeyStatus;
  onOpenSettings: () => void;
  onDismiss: () => void;
}

export function OverlayHotkeyConflictBanner({
  status,
  onOpenSettings,
  onDismiss,
}: Props) {
  const { t } = useTranslation();
  const display = formatShortcutDisplay(status.shortcut);

  return (
    <div
      className="reminder-banner reminder-banner--hotkey"
      role="alert"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">{t("hotkey.banner.label")}</span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          {t("hotkey.banner.detail", { shortcut: display })}
        </span>
      </div>
      <button type="button" className="reminder-banner__action" onClick={onOpenSettings}>
        {t("hotkey.banner.openSettings")}
      </button>
      <button
        type="button"
        className="reminder-banner__dismiss"
        onClick={onDismiss}
        title={t("hotkey.banner.dismiss")}
        aria-label={t("hotkey.banner.dismiss")}
      >
        ×
      </button>
    </div>
  );
}
