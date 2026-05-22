import { useCallback, useEffect, useState } from "react";
import type { AppSettings, OverlayHotkeyStatus } from "../types";
import {
  formatShortcutDisplay,
  isOverlayHotkeyConflict,
  keyboardEventToShortcut,
} from "../utils/hotkeyFormat";
import { DEFAULT_OVERLAY_HOTKEY } from "../app/overlayState";

type CapturePhase = "idle" | "capturing" | "confirm";

interface Props {
  settings: AppSettings;
  hotkeyStatus: OverlayHotkeyStatus | null;
  onSaveHotkey: (
    patch: Partial<Pick<AppSettings, "overlayHotkeyEnabled" | "overlayHotkey">>,
  ) => Promise<OverlayHotkeyStatus>;
}

export function OverlayHotkeySection({
  settings,
  hotkeyStatus,
  onSaveHotkey,
}: Props) {
  const [capturePhase, setCapturePhase] = useState<CapturePhase>("idle");
  const [pendingShortcut, setPendingShortcut] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeShortcut = hotkeyStatus?.shortcut ?? settings.overlayHotkey;
  const displayShortcut = formatShortcutDisplay(activeShortcut);
  const conflict = isOverlayHotkeyConflict(hotkeyStatus);

  const runSave = useCallback(
    async (
      patch: Partial<Pick<AppSettings, "overlayHotkeyEnabled" | "overlayHotkey">>,
    ) => {
      setBusy(true);
      setFeedback(null);
      try {
        const status = await onSaveHotkey(patch);
        if (isOverlayHotkeyConflict(status)) {
          setFeedback(
            status.error ??
              `${formatShortcutDisplay(status.shortcut)} 無法註冊，熱鍵已停用。`,
          );
        } else if (patch.overlayHotkeyEnabled === false) {
          setFeedback("全局熱鍵已關閉。");
        } else {
          setFeedback(`已啟用：${formatShortcutDisplay(status.shortcut)}`);
        }
        return status;
      } catch (e) {
        setFeedback(String(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [onSaveHotkey],
  );

  useEffect(() => {
    if (capturePhase !== "capturing") {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === "Escape") {
        setCapturePhase("idle");
        setPendingShortcut(null);
        return;
      }

      const shortcut = keyboardEventToShortcut(event);
      if (!shortcut) {
        return;
      }

      setPendingShortcut(shortcut);
      setCapturePhase("confirm");
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [capturePhase]);

  const handleEnableChange = (enabled: boolean) => {
    void runSave({ overlayHotkeyEnabled: enabled });
  };

  const handleReset = () => {
    void runSave({
      overlayHotkeyEnabled: true,
      overlayHotkey: DEFAULT_OVERLAY_HOTKEY,
    });
  };

  const handleConfirmCapture = () => {
    if (!pendingShortcut) {
      return;
    }
    void runSave({
      overlayHotkeyEnabled: true,
      overlayHotkey: pendingShortcut,
    }).finally(() => {
      setCapturePhase("idle");
      setPendingShortcut(null);
    });
  };

  const handleCancelCapture = () => {
    setCapturePhase("idle");
    setPendingShortcut(null);
  };

  return (
    <section className="hotkey-section">
      <h3 className="settings-section-title">Overlay 熱鍵</h3>

      <label className="check">
        <input
          type="checkbox"
          checked={settings.overlayHotkeyEnabled}
          disabled={busy || capturePhase === "capturing"}
          onChange={(e) => handleEnableChange(e.target.checked)}
        />
        啟用全局熱鍵（遊戲中也可切換顯示／隱藏）
      </label>

      <div className="hotkey-section__current">
        <span className="hotkey-section__label">目前快捷鍵</span>
        <strong className="hotkey-section__value">
          {settings.overlayHotkeyEnabled ? displayShortcut : "（已關閉）"}
        </strong>
        {settings.overlayHotkeyEnabled && hotkeyStatus?.registered ? (
          <span className="hotkey-section__badge hotkey-section__badge--ok">已註冊</span>
        ) : null}
        {conflict ? (
          <span className="hotkey-section__badge hotkey-section__badge--error">
            未生效
          </span>
        ) : null}
      </div>

      <div className="row">
        <button
          type="button"
          disabled={busy || !settings.overlayHotkeyEnabled || capturePhase !== "idle"}
          onClick={() => {
            setFeedback(null);
            setCapturePhase("capturing");
          }}
        >
          修改…
        </button>
        <button
          type="button"
          className="ghost"
          disabled={busy || capturePhase !== "idle"}
          onClick={handleReset}
        >
          重設為 {DEFAULT_OVERLAY_HOTKEY}
        </button>
      </div>

      {capturePhase === "capturing" ? (
        <div className="hotkey-section__capture" role="status">
          <p>請按下新的快捷鍵（Esc 取消）</p>
        </div>
      ) : null}

      {capturePhase === "confirm" && pendingShortcut ? (
        <div className="hotkey-section__confirm">
          <p>
            偵測到：<strong>{formatShortcutDisplay(pendingShortcut)}</strong>
          </p>
          <div className="confirm-dialog__actions">
            <button type="button" disabled={busy} onClick={handleConfirmCapture}>
              確認並儲存
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={handleCancelCapture}
            >
              取消
            </button>
          </div>
        </div>
      ) : null}

      {conflict ? (
        <p className="error">
          {hotkeyStatus?.error ??
            `${displayShortcut} 無法註冊，可能被其他程式占用；全局熱鍵目前已停用。`}
        </p>
      ) : null}

      {feedback ? <p className={conflict ? "hint" : "msg"}>{feedback}</p> : null}

      <p className="hint">
        修改或重設會<strong>立即儲存</strong>，無需關閉設定。預設 F6：隱藏前是什麼模式（完整視窗或浮球），再按會在<strong>同一位置、同一模式</strong>顯示。
      </p>
    </section>
  );
}
