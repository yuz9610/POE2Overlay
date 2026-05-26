import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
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
              t("hotkey.saveConflict", {
                shortcut: formatShortcutDisplay(status.shortcut),
              }),
          );
        } else if (patch.overlayHotkeyEnabled === false) {
          setFeedback(t("hotkey.saveDisabled"));
        } else {
          setFeedback(
            t("hotkey.saveOk", {
              shortcut: formatShortcutDisplay(status.shortcut),
            }),
          );
        }
        return status;
      } catch (e) {
        setFeedback(String(e));
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [onSaveHotkey, t],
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
      <h3 className="settings-section-title">{t("hotkey.sectionTitle")}</h3>

      <label className="check">
        <input
          type="checkbox"
          checked={settings.overlayHotkeyEnabled}
          disabled={busy || capturePhase === "capturing"}
          onChange={(e) => handleEnableChange(e.target.checked)}
        />
        {t("hotkey.enable")}
      </label>

      <div className="hotkey-section__current">
        <span className="hotkey-section__label">{t("hotkey.currentLabel")}</span>
        <strong className="hotkey-section__value">
          {settings.overlayHotkeyEnabled ? displayShortcut : t("hotkey.disabledLabel")}
        </strong>
        {settings.overlayHotkeyEnabled && hotkeyStatus?.registered ? (
          <span className="hotkey-section__badge hotkey-section__badge--ok">
            {t("hotkey.badgeRegistered")}
          </span>
        ) : null}
        {conflict ? (
          <span className="hotkey-section__badge hotkey-section__badge--error">
            {t("hotkey.badgeConflict")}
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
          {t("hotkey.edit")}
        </button>
        <button
          type="button"
          className="ghost"
          disabled={busy || capturePhase !== "idle"}
          onClick={handleReset}
        >
          {t("hotkey.resetTo", { shortcut: DEFAULT_OVERLAY_HOTKEY })}
        </button>
      </div>

      {capturePhase === "capturing" ? (
        <div className="hotkey-section__capture" role="status">
          <p>{t("hotkey.capturePrompt")}</p>
        </div>
      ) : null}

      {capturePhase === "confirm" && pendingShortcut ? (
        <div className="hotkey-section__confirm">
          <p>
            {t("hotkey.confirmDetected")}
            <strong>{formatShortcutDisplay(pendingShortcut)}</strong>
          </p>
          <div className="confirm-dialog__actions">
            <button type="button" disabled={busy} onClick={handleConfirmCapture}>
              {t("hotkey.confirmSave")}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={handleCancelCapture}
            >
              {t("hotkey.confirmCancel")}
            </button>
          </div>
        </div>
      ) : null}

      {conflict ? (
        <p className="error">
          {hotkeyStatus?.error ??
            t("hotkey.conflict", { shortcut: displayShortcut })}
        </p>
      ) : null}

      {feedback ? <p className={conflict ? "hint" : "msg"}>{feedback}</p> : null}

      <p className="hint">{t("hotkey.bottomHint")}</p>
    </section>
  );
}
