import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import type { CSSProperties } from "react";
import {
  collapseFloatingBallFrame,
  expandFloatingBallForHint,
  getFloatingBallScreenRect,
  getMonitorWorkArea,
  isValidOverlayFrame,
  loadPersistedOverlayWindowFrame,
  moveWindowToFloatingBall,
  onOverlayHotkeyShow,
  readWindowFrame,
  restoreWindowFrameFromBallAnchor,
  setCompactWindowMode,
  startOverlayDragging,
  startOverlayResizeDragging,
  type MinimizeToBallResult,
} from "./api/tauri";
import { clampOpacity, useOverlayData } from "./app/useOverlayData";
import { clampCompactAreaHintDurationMs } from "./app/overlayState";
import { debugCompactMode } from "./app/compactModeDebug";
import { appendOverlayDevLog, clearOverlayDevLog, useOverlayDevLogLines } from "./app/overlayDevLog";
import {
  clampFloatingHintSize,
  DEFAULT_FLOATING_HINT_PLACEMENT,
  FLOATING_BALL_SIZE,
  resolveFloatingHintPlacement,
  resolveFloatingHintSizeLimits,
  type FloatingHintPlacement,
} from "./app/floatingHintLayout";
import { CardStack, useCardStack } from "./cards";
import {
  CompactAreaToastView,
  type CompactAreaToastData,
} from "./components/CompactAreaToastView";
import { ClientTxtHealthIndicator } from "./components/ClientTxtHealthIndicator";
import { OverlayHotkeyConflictBanner } from "./components/OverlayHotkeyConflictBanner";
import { SettingsPanel } from "./components/SettingsPanel";
import { WindowControls } from "./components/WindowControls";
import { ReminderStack, useReminders } from "./reminders";
import { isOverlayHotkeyConflict } from "./utils/hotkeyFormat";
import type { AppSettings, AreaEvent } from "./types";

interface SavedWindowState extends MinimizeToBallResult {}

interface BallPointerInteraction {
  pointerId: number;
  altClickIntent: boolean;
  dragStarted: boolean;
}

interface HintLayoutState {
  placement: FloatingHintPlacement;
  toastWidth: number;
  toastHeight: number;
  ready: boolean;
}

function areaEventKey(area: AreaEvent) {
  return `${area.timestamp}:${area.area}`;
}

function buildCompactAreaToast(
  area: AreaEvent,
  settings: AppSettings,
  hasActiveBuild: boolean,
): CompactAreaToastData | null {
  const hint = area.hint.trim();
  const extraHint = hasActiveBuild ? area.extraHint.trim() : "";
  const hasDisplayableHint =
    area.hasCustomHint || extraHint.length > 0 || settings.showWhenNoHint;

  if (!hasDisplayableHint) {
    return null;
  }

  return {
    key: areaEventKey(area),
    area: area.area,
    areaLevel: area.areaLevel,
    hint,
    extraHint,
  };
}

export default function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [compactAreaToast, setCompactAreaToast] =
    useState<CompactAreaToastData | null>(null);
  const [hintLayout, setHintLayout] = useState<HintLayoutState | null>(null);
  const overlayDevLogLines = useOverlayDevLogLines();
  const savedWindowStateRef = useRef<SavedWindowState | null>(null);
  const lastAreaToastKeyRef = useRef<string | null>(null);
  const hintPlacementRef = useRef<FloatingHintPlacement>(
    DEFAULT_FLOATING_HINT_PLACEMENT,
  );
  const measureRef = useRef<HTMLDivElement | null>(null);
  const ballPointerRef = useRef<BallPointerInteraction | null>(null);
  const hintExpandedRef = useRef(false);
  const isRestoringFromBallRef = useRef(false);
  const restoreRequestIdRef = useRef(0);
  const compactSessionRestoredRef = useRef(false);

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
    devPanelProps: {
      clientLines,
      overlayLogLines: overlayDevLogLines,
      processStats,
      watcherStatus,
    },
  });
  const { reminders, dismissFlaskReminder, dismissGemReminder } = useReminders(
    profilesState?.activeProfileName ?? character?.name ?? "",
    character,
    flaskReminderConfigs,
    gemReminderConfigs,
  );

  useEffect(() => {
    if (settings.devMode) {
      appendOverlayDevLog("Dev mode enabled");
      return;
    }
    clearOverlayDevLog();
  }, [settings.devMode]);

  useEffect(() => {
    if (compactSessionRestoredRef.current || !settings.compactMode) {
      return;
    }
    compactSessionRestoredRef.current = true;

    void (async () => {
      const frame = await loadPersistedOverlayWindowFrame();
      const anchorOffset = settings.compactOverlayAnchorOffset;
      if (frame && anchorOffset) {
        savedWindowStateRef.current = {
          frame,
          anchorOffset,
        };
      }
      await setCompactWindowMode(true);
      setIsCompact(true);
      debugCompactMode(settings.devMode, "restored compact session from settings", {
        ballState: settings.compactBallState ?? null,
        anchorOffset: anchorOffset ?? null,
      });
    })();
  }, [
    settings.compactMode,
    settings.compactBallState,
    settings.compactOverlayAnchorOffset,
    settings.devMode,
  ]);

  useEffect(() => {
    if (!lastArea) {
      return;
    }

    const key = areaEventKey(lastArea);
    if (lastAreaToastKeyRef.current === key) {
      return;
    }
    lastAreaToastKeyRef.current = key;

    if (!isCompact) {
      debugCompactMode(settings.devMode, "compact area hint suppressed: full overlay");
      setCompactAreaToast(null);
      setHintLayout(null);
      return;
    }

    if (!settings.compactAreaHintEnabled) {
      debugCompactMode(settings.devMode, "compact area hint suppressed: disabled");
      setCompactAreaToast(null);
      setHintLayout(null);
      return;
    }

    const hasActiveBuild =
      (profilesState?.activeBuildFile ?? "").trim().length > 0;
    const toast = buildCompactAreaToast(lastArea, settings, hasActiveBuild);
    if (!toast) {
      debugCompactMode(settings.devMode, "compact area hint suppressed: no hint");
      setCompactAreaToast(null);
      setHintLayout(null);
      return;
    }

    setHintLayout(null);
    setCompactAreaToast(toast);
  }, [isCompact, lastArea, profilesState?.activeBuildFile, settings]);

  useLayoutEffect(() => {
    if (!compactAreaToast || !isCompact || !measureRef.current) {
      return;
    }

    let cancelled = false;

    void (async () => {
      const measureEl = measureRef.current;
      if (!measureEl) {
        return;
      }

      const workArea = await getMonitorWorkArea();
      const limits = resolveFloatingHintSizeLimits(workArea);
      measureEl.style.maxWidth = `${limits.maxWidth}px`;
      measureEl.style.maxHeight = `${limits.maxHeight}px`;
      const measuredWidth = Math.ceil(measureEl.scrollWidth);
      const measuredHeight = Math.ceil(measureEl.scrollHeight);
      const { width: toastWidth, height: toastHeight } = clampFloatingHintSize(
        measuredWidth,
        measuredHeight,
        limits,
      );

      const activeHintPlacement = hintExpandedRef.current
        ? hintPlacementRef.current
        : null;
      const ballRect = await getFloatingBallScreenRect(
        FLOATING_BALL_SIZE,
        activeHintPlacement,
      );
      const placement = resolveFloatingHintPlacement(
        ballRect,
        toastWidth,
        toastHeight,
        workArea,
      );

      await expandFloatingBallForHint(
        toastWidth,
        toastHeight,
        placement,
        FLOATING_BALL_SIZE,
        activeHintPlacement,
      );

      debugCompactMode(settings.devMode, "compact area hint expand", {
        area: compactAreaToast.area,
        activeHintPlacement,
        nextPlacement: placement,
        toastWidth,
        toastHeight,
        ballRect,
      });

      if (cancelled || !compactAreaToast) {
        if (!cancelled) {
          hintExpandedRef.current = false;
          await collapseFloatingBallFrame(
            FLOATING_BALL_SIZE,
            placement,
          );
        }
        return;
      }

      hintPlacementRef.current = placement;
      hintExpandedRef.current = true;
      setHintLayout({ placement, toastWidth, toastHeight, ready: true });

      debugCompactMode(settings.devMode, "compact area hint shown", {
        area: compactAreaToast.area,
        hasActiveBuild:
          (profilesState?.activeBuildFile ?? "").trim().length > 0,
        durationMs: settings.compactAreaHintDurationMs,
        placement,
        toastWidth,
        toastHeight,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [compactAreaToast?.key, isCompact, profilesState?.activeBuildFile, settings.devMode, settings.compactAreaHintDurationMs]);

  useEffect(() => {
    if (!compactAreaToast) {
      return;
    }
    const timeout = window.setTimeout(() => {
      setCompactAreaToast((current) =>
        current?.key === compactAreaToast.key ? null : current,
      );
    }, clampCompactAreaHintDurationMs(settings.compactAreaHintDurationMs));
    return () => {
      window.clearTimeout(timeout);
    };
  }, [compactAreaToast, settings.compactAreaHintDurationMs]);

  useEffect(() => {
    if (!isCompact || compactAreaToast || isRestoringFromBallRef.current) {
      return;
    }

    if (!hintExpandedRef.current) {
      return;
    }

    hintExpandedRef.current = false;
    void collapseFloatingBallFrame(
      FLOATING_BALL_SIZE,
      hintPlacementRef.current,
    );
    setHintLayout(null);
  }, [compactAreaToast, isCompact]);

  const startResize = async () => {
    await startOverlayResizeDragging();
  };

  const minimizeToFloatingBall = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const buttonRect = event.currentTarget.getBoundingClientRect();
    const anchorClientX = buttonRect.left + buttonRect.width / 2;
    const anchorClientY = buttonRect.top + buttonRect.height / 2;

    setCompactAreaToast(null);
    setHintLayout(null);
    hintExpandedRef.current = false;
    hintPlacementRef.current = DEFAULT_FLOATING_HINT_PLACEMENT;
    const saved = await moveWindowToFloatingBall(
      anchorClientX,
      anchorClientY,
      FLOATING_BALL_SIZE,
    );
    savedWindowStateRef.current = saved;
    setIsCompact(true);

    debugCompactMode(settings.devMode, "minimized to floating ball", {
      overlayFrame: {
        x: saved.frame.position.x,
        y: saved.frame.position.y,
        width: saved.frame.size.width,
        height: saved.frame.size.height,
      },
      anchorOffset: saved.anchorOffset,
    });
  };

  const restoreFromFloatingBall = async (source: string) => {
    if (isRestoringFromBallRef.current) {
      debugCompactMode(settings.devMode, "restore skipped: already in progress", {
        source,
      });
      return;
    }

    const requestId = restoreRequestIdRef.current + 1;
    restoreRequestIdRef.current = requestId;
    isRestoringFromBallRef.current = true;

    try {
      const saved = savedWindowStateRef.current;
      const ballFrameBefore = await readWindowFrame();
      const savedFrame =
        saved?.frame ?? (await loadPersistedOverlayWindowFrame());
      const anchorOffset =
        saved?.anchorOffset ??
        (savedFrame
          ? {
              x: savedFrame.size.width / 2,
              y: savedFrame.size.height / 2,
            }
          : null);

      debugCompactMode(settings.devMode, "restore requested", {
        source,
        requestId,
        hasSavedSession: saved != null,
        ballFrameBefore: {
          x: ballFrameBefore.position.x,
          y: ballFrameBefore.position.y,
          width: ballFrameBefore.size.width,
          height: ballFrameBefore.size.height,
        },
        savedFrame: savedFrame
          ? {
              x: savedFrame.position.x,
              y: savedFrame.position.y,
              width: savedFrame.size.width,
              height: savedFrame.size.height,
            }
          : null,
        anchorOffset,
      });

      if (!savedFrame || !isValidOverlayFrame(savedFrame) || !anchorOffset) {
        debugCompactMode(settings.devMode, "restore aborted: invalid saved frame", {
          source,
          requestId,
          hasSavedFrame: savedFrame != null,
          frameValid: savedFrame ? isValidOverlayFrame(savedFrame) : false,
        });
        return;
      }

      const restoreResult = await restoreWindowFrameFromBallAnchor(
        savedFrame,
        anchorOffset,
        FLOATING_BALL_SIZE,
      );

      if (restoreRequestIdRef.current !== requestId) {
        debugCompactMode(settings.devMode, "restore result ignored: stale request", {
          source,
          requestId,
        });
        return;
      }

      savedWindowStateRef.current = null;
      setCompactAreaToast(null);
      setHintLayout(null);
      hintExpandedRef.current = false;
      hintPlacementRef.current = DEFAULT_FLOATING_HINT_PLACEMENT;
      setIsCompact(false);

      const overlayFrameAfter = await readWindowFrame();
      debugCompactMode(settings.devMode, "restore completed", {
        source,
        requestId,
        ballFrameBefore: {
          x: ballFrameBefore.position.x,
          y: ballFrameBefore.position.y,
          width: ballFrameBefore.size.width,
          height: ballFrameBefore.size.height,
        },
        overlayPosition: {
          x: restoreResult.overlayPosition.x,
          y: restoreResult.overlayPosition.y,
        },
        overlayFrameAfter: {
          x: overlayFrameAfter.position.x,
          y: overlayFrameAfter.position.y,
          width: overlayFrameAfter.size.width,
          height: overlayFrameAfter.size.height,
        },
      });
    } catch (error) {
      debugCompactMode(settings.devMode, "restore failed", {
        source,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      if (restoreRequestIdRef.current === requestId) {
        isRestoringFromBallRef.current = false;
      }
    }
  };

  useEffect(() => {
    let cancelled = false;
    const unlistenPromise = onOverlayHotkeyShow(() => {
      if (cancelled) {
        return;
      }
      void restoreFromFloatingBall("overlay-hotkey");
    });
    return () => {
      cancelled = true;
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const startOverlayMove = async (event: MouseEvent<HTMLElement>) => {
    if (!event.altKey || !event.ctrlKey) {
      return;
    }

    event.preventDefault();
    await startOverlayDragging();
  };

  const startMove = async (event: MouseEvent<HTMLDivElement>) => {
    if (!event.altKey || !event.ctrlKey) {
      return;
    }

    if (isCompact) {
      await startOverlayMove(event);
      return;
    }

    if (event.target !== event.currentTarget) {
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

  const handleFloatingBallPointerDown = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    if (event.altKey && event.ctrlKey) {
      event.preventDefault();
      event.stopPropagation();
      ballPointerRef.current = {
        pointerId: event.pointerId,
        altClickIntent: false,
        dragStarted: true,
      };
      debugCompactMode(settings.devMode, "floating ball drag started", {
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
      });
      void startOverlayDragging();
      return;
    }

    if (!event.altKey || event.ctrlKey) {
      debugCompactMode(settings.devMode, "floating ball pointerdown ignored", {
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
      });
      return;
    }

    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    ballPointerRef.current = {
      pointerId: event.pointerId,
      altClickIntent: true,
      dragStarted: false,
    };
    debugCompactMode(settings.devMode, "floating ball alt-click armed", {
      pointerId: event.pointerId,
    });
  };

  const finishFloatingBallPointer = (
    event: PointerEvent<HTMLButtonElement>,
    reason: "up" | "cancel",
  ) => {
    const state = ballPointerRef.current;
    if (!state || state.pointerId !== event.pointerId) {
      return;
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    ballPointerRef.current = null;

    if (state.dragStarted || !state.altClickIntent) {
      debugCompactMode(settings.devMode, "floating ball pointer finished without restore", {
        reason,
        dragStarted: state.dragStarted,
        altClickIntent: state.altClickIntent,
      });
      return;
    }

    debugCompactMode(settings.devMode, "floating ball alt-click restore", {
      reason,
      altKeyAtUp: event.altKey,
      ctrlKeyAtUp: event.ctrlKey,
    });
    void restoreFromFloatingBall("floating-ball-alt-click");
  };

  const handleFloatingBallPointerUp = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    finishFloatingBallPointer(event, "up");
  };

  const handleFloatingBallPointerCancel = (
    event: PointerEvent<HTMLButtonElement>,
  ) => {
    finishFloatingBallPointer(event, "cancel");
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
        <>
          {compactAreaToast ? (
            <>
              <CompactAreaToastView
                ref={measureRef}
                toast={compactAreaToast}
                measure
              />
              {hintLayout?.ready ? (
                <CompactAreaToastView
                  toast={compactAreaToast}
                  placement={hintLayout.placement}
                  maxWidth={hintLayout.toastWidth}
                  maxHeight={hintLayout.toastHeight}
                />
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            className={[
              "floating-ball",
              hintLayout?.ready
                ? `floating-ball--${hintLayout.placement}`
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
            onPointerDown={handleFloatingBallPointerDown}
            onPointerUp={handleFloatingBallPointerUp}
            onPointerCancel={handleFloatingBallPointerCancel}
            title="Restore overlay (Alt+click)"
            aria-label="Restore overlay"
          >
            POE
          </button>
        </>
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
