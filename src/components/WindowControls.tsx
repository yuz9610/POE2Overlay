import type { MouseEvent } from "react";
import { quitOverlayApplication } from "../api/tauri";

interface Props {
  onMinimize: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function WindowControls({ onMinimize }: Props) {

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
        title="最小化"
        aria-label="最小化"
      >
        ─
      </button>
      <button
        type="button"
        className="chrome-btn chrome-btn--close"
        onClick={quitApplication}
        title="關閉"
        aria-label="關閉"
      >
        ×
      </button>
    </div>
  );
}
