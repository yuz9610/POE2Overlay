import type { MouseEvent } from "react";
import { hideOverlayWindow } from "../api/tauri";

interface Props {
  onMinimize: (event: MouseEvent<HTMLButtonElement>) => void;
}

export function WindowControls({ onMinimize }: Props) {

  const closeToTray = () => {
    void hideOverlayWindow();
  };

  return (
    <div className="window-controls">
      <button
        type="button"
        className="chrome-btn"
        onClick={onMinimize}
        title="最小化"
        aria-label="最小化"
      >
        ─
      </button>
      <button
        type="button"
        className="chrome-btn chrome-btn--close"
        onClick={closeToTray}
        title="關閉到托盤"
        aria-label="關閉到托盤"
      >
        ×
      </button>
    </div>
  );
}
