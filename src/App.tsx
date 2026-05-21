import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { CSSProperties } from "react";
import {
  moveWindowToFloatingBall,
  onOverlayHotkeyShow,
  restoreWindowFrame,
  startOverlayDragging,
  startOverlayResizeDragging,
  type WindowFrameState,
} from "./api/tauri";
import { clampOpacity, useOverlayData } from "./app/useOverlayData";
import { CardStack, useCardStack } from "./cards";
import { ClientTxtHealthIndicator } from "./components/ClientTxtHealthIndicator";
import { DevPanel } from "./components/DevPanel";
import { OverlayHotkeyConflictBanner } from "./components/OverlayHotkeyConflictBanner";
import { SettingsPanel } from "./components/SettingsPanel";
import { WindowControls } from "./components/WindowControls";
import { ReminderStack, useReminders } from "./reminders";
import { isOverlayHotkeyConflict } from "./utils/hotkeyFormat";
import type { AppSettings } from "./types";

const FLOATING_BALL_SIZE = 52;

interface SavedWindowState {
  frame: WindowFrameState;
}

export default function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const devLogRef = useRef<HTMLPreElement | null>(null);
  const savedWindowStateRef = useRef<SavedWindowState | null>(null);

  const {
    settings,
    lastArea,
    buildInfo,
    character,
    profilesState,
    clientLines,
    buildFiles,
    buildFileWarning,
    overlayHotkeyStatus,
    hotkeyConflictDismissed,
    flaskReminderConfigs,
    gemReminderConfigs,
    watcherStatus,
    watcherStatusView,
    clientTxtHealth,
    error,
    processStats,
    collectionTasksRevision,
    syncAreaCompletions,
    switchProfile,
    setProfileBuildFile,
    dismissBuildFileWarning,
    dismissHotkeyConflict,
    saveOverlayHotkeySettings,
    saveSettings,
  } = useOverlayData();

  const cardStack = useCardStack({
    settingsOpen,
    isCompact,
    lastArea,
    buildInfo,
    character,
    devMode: settings.devMode,
    gemReminderConfigs,
    collectionTasksRevision,
    syncAreaCompletions,
  });
  const { reminders, dismissFlaskReminder, dismissGemReminder } = useReminders(
    profilesState?.activeProfileName ?? character?.name ?? "",
    character,
    flaskReminderConfigs,
    gemReminderConfigs,
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "F10") {
        event.preventDefault();
        setSettingsOpen((open) => (open ? open : true));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const log = devLogRef.current;
    if (log) {
      log.scrollTop = log.scrollHeight;
    }
  }, [clientLines]);

  const startResize = async () => {
    await startOverlayResizeDragging();
  };

  const minimizeToFloatingBall = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    setIsCompact(true);
    const frame = await moveWindowToFloatingBall(
      event.clientX,
      event.clientY,
      FLOATING_BALL_SIZE,
    );
    savedWindowStateRef.current = { frame };
  };

  const restoreFromFloatingBall = async () => {
    const saved = savedWindowStateRef.current;
    if (!saved) {
      setIsCompact(false);
      return;
    }

    await restoreWindowFrame(saved.frame);
    savedWindowStateRef.current = null;
    setIsCompact(false);
  };

  useEffect(() => {
    let cancelled = false;
    const unlistenPromise = onOverlayHotkeyShow(() => {
      if (cancelled) {
        return;
      }
      void restoreFromFloatingBall();
    });
    return () => {
      cancelled = true;
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const startMove = async (event: MouseEvent<HTMLDivElement>) => {
    if (!event.altKey || event.target !== event.currentTarget) {
      return;
    }

    const app = event.currentTarget;
    const rect = app.getBoundingClientRect();
    const style = window.getComputedStyle(app);
    const padTop = Number.parseFloat(style.paddingTop);
    const padRight = Number.parseFloat(style.paddingRight);
    const padBottom = Number.parseFloat(style.paddingBottom);
    const padLeft = Number.parseFloat(style.paddingLeft);
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const inPadding =
      x < padLeft ||
      x > rect.width - padRight ||
      y < padTop ||
      y > rect.height - padBottom;

    if (!inPadding) {
      return;
    }

    await startOverlayDragging();
  };

  const openSettingsPanel = () => {
    cardStack.collapseCollectionForSettings();
    setSettingsOpen(true);
  };

  const handleSaveSettings = async (next: AppSettings) => {
    const saved = await saveSettings(next);
    if (!saved) {
      return;
    }
    setSettingsOpen(false);
    cardStack.collapseCollectionForSettings();
  };

  const showOverlayToolbar = !settingsOpen;
  const showReminders = !settingsOpen && reminders.length > 0;
  const showHotkeyConflict =
    !settingsOpen &&
    !hotkeyConflictDismissed &&
    isOverlayHotkeyConflict(overlayHotkeyStatus);
  const characterAscendency = buildInfo?.character?.ascendancies.find(Boolean);

  return (
    <div
      className={isCompact ? "app app--compact" : "app"}
      onMouseDown={startMove}
      style={
        { "--panel-alpha": String(clampOpacity(settings.opacity)) } as CSSProperties &
          Record<"--panel-alpha", string>
      }
    >
      {isCompact ? (
        <button
          type="button"
          className="floating-ball"
          onClick={restoreFromFloatingBall}
          title="Restore overlay"
          aria-label="Restore overlay"
        >
          POE
        </button>
      ) : (
        <>
          {showOverlayToolbar && (
            <div className="overflow-menu-bar">
              <div className="overflow-menu-bar__leading">
                <ClientTxtHealthIndicator
                  health={clientTxtHealth}
                  onOpenDiagnostics={
                    clientTxtHealth.isActionRequired ? openSettingsPanel : undefined
                  }
                />
                {character && (
                  <div className="overflow-menu-bar__character">
                    <strong>{character.name}</strong>
                    <span>{character.className}</span>
                    {characterAscendency && <span>{characterAscendency}</span>}
                    <span>Lv {character.level}</span>
                  </div>
                )}
              </div>
              <div className="overflow-menu-bar__actions">
                <button
                  type="button"
                  className={
                    cardStack.smartResizeEnabled
                      ? "chrome-btn chrome-btn--toggle is-active"
                      : "chrome-btn chrome-btn--toggle"
                  }
                  onClick={cardStack.toggleSmartResize}
                  title={
                    cardStack.smartResizeEnabled
                      ? "智能 resize 已啟用"
                      : "啟用智能 resize"
                  }
                  aria-label={
                    cardStack.smartResizeEnabled
                      ? "智能 resize 已啟用"
                      : "啟用智能 resize"
                  }
                  aria-pressed={cardStack.smartResizeEnabled}
                >
                  &#8597;
                </button>
                <button
                  type="button"
                  className="chrome-btn"
                  onClick={openSettingsPanel}
                  title="Settings"
                  aria-label="Settings"
                >
                  &#9881;
                </button>
                <WindowControls onMinimize={minimizeToFloatingBall} />
              </div>
            </div>
          )}
          {showHotkeyConflict && overlayHotkeyStatus ? (
            <OverlayHotkeyConflictBanner
              status={overlayHotkeyStatus}
              onOpenSettings={openSettingsPanel}
              onDismiss={dismissHotkeyConflict}
            />
          ) : null}
          {showReminders && (
            <ReminderStack
              reminders={reminders}
              onDismissFlask={dismissFlaskReminder}
              onDismissGem={dismissGemReminder}
            />
          )}
          {settingsOpen ? (
            <SettingsPanel
              settings={settings}
              buildFiles={buildFiles}
              buildFileWarning={buildFileWarning}
              clientTxtHealth={clientTxtHealth}
              watcherStatusView={watcherStatusView}
              profilesState={profilesState}
              error={error}
              hotkeyStatus={overlayHotkeyStatus}
              onSaveHotkey={saveOverlayHotkeySettings}
              onSave={(next) => {
                void handleSaveSettings(next);
              }}
              onClose={() => setSettingsOpen(false)}
              onProfileChange={switchProfile}
              onProfileBuildChange={setProfileBuildFile}
            />
          ) : (
            <>
              {buildFileWarning && (
                <div
                  className="confirm-dialog__backdrop"
                  onMouseDown={dismissBuildFileWarning}
                >
                  <div
                    className="confirm-dialog"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="build-warning-title"
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    <div className="confirm-dialog__header">
                      <h3 id="build-warning-title">BD 檔案缺失</h3>
                      <button
                        type="button"
                        className="chrome-btn chrome-btn--close"
                        onClick={dismissBuildFileWarning}
                        title="關閉"
                        aria-label="關閉"
                      >
                        ×
                      </button>
                    </div>
                    <p className="confirm-dialog__message">{buildFileWarning}</p>
                    <div className="confirm-dialog__actions">
                      <button type="button" onClick={openSettingsPanel}>
                        開啟設定
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={dismissBuildFileWarning}
                      >
                        知道了
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <CardStack {...cardStack.cardStackProps} />
            </>
          )}
          {settings.devMode && (
            <DevPanel
              clientLines={clientLines}
              processStats={processStats}
              watcherStatus={watcherStatus}
              logRef={devLogRef}
            />
          )}
          <button
            type="button"
            className="resize-handle"
            onMouseDown={startResize}
            title="Resize window"
            aria-label="Resize window"
          />
        </>
      )}
    </div>
  );
}
