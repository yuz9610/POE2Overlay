import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { quitOverlayApplication } from "../api/tauri";

interface Props {
  onMinimize: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function WindowControls({ onMinimize }: Props) {
  const { t } = useTranslation();

  const quitApplication = () => {
    void quitOverlayApplication();
  };

  return (
    <div className="window-controls">
      <button
        type="button"
        className="chrome-btn"
        data-walkthrough-target="floating-ball-minimize"
        onClick={onMinimize}
        title={t("header.minimize")}
        aria-label={t("header.minimize")}
      >
        ─
      </button>
      <button
        type="button"
        className="chrome-btn chrome-btn--close"
        onClick={quitApplication}
        title={t("header.close")}
        aria-label={t("header.close")}
      >
        ×
      </button>
    </div>
  );
}
