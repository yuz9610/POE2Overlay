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
  const display = formatShortcutDisplay(status.shortcut);

  return (
    <div
      className="reminder-banner reminder-banner--hotkey"
      role="alert"
      aria-live="polite"
    >
      <div className="reminder-banner__content">
        <span className="reminder-banner__label">熱鍵衝突</span>
        <span className="reminder-banner__sep" aria-hidden="true">
          ·
        </span>
        <span className="reminder-banner__detail">
          全局熱鍵 <strong>{display}</strong> 無法註冊，熱鍵已停用。請在設定中修改或重設。
        </span>
      </div>
      <button type="button" className="reminder-banner__action" onClick={onOpenSettings}>
        設定
      </button>
      <button
        type="button"
        className="reminder-banner__dismiss"
        onClick={onDismiss}
        title="關閉提醒"
        aria-label="關閉提醒"
      >
        ×
      </button>
    </div>
  );
}
