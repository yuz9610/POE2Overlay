import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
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
  nudgeOverlayWindowIntoWorkArea,
  onOverlayHotkeyVisible,
  persistOverlayWindowState,
  readWindowFrame,
  restoreWindowFrameFromBallAnchor,
  setCompactWindowMode,
  setWalkthroughSessionActive,
  cancelPendingWindowStateSaves,
  startOverlayDragging,
  startOverlayResizeDragging,
  type MinimizeToBallResult,
} from "./api/tauri";
import {
  buildOnboardingSampleProfilesState,
  getOnboardingSampleArea,
  getOnboardingSampleBuildWarning,
  getOnboardingSampleCharacter,
  getOnboardingSampleClientTxtWarning,
  getOnboardingSampleCompactToast,
  ONBOARDING_SAMPLE_BUILD_FILE,
  ONBOARDING_SAMPLE_CLIENT_TXT_HEALTH,
  ONBOARDING_SAMPLE_CLIENT_TXT_PATH,
  ONBOARDING_SAMPLE_EXPAND_GEAR_ID,
  ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW,
  withOnboardingExtraHint,
} from "./app/onboardingSampleData";
import {
  normalizeOverlayWindowAtStartup,
} from "./app/overlayWindowLayout/schedule";
import {
  applyWalkthroughCompactPreviewLayout,
  applyWalkthroughOverlayLayoutCached,
  bootstrapWalkthroughWindowLayout,
  fitWalkthroughWindowAfterLayout,
  getWalkthroughLayoutMode,
  isWalkthroughCompactLayoutMode,
  restoreWalkthroughWindowLayout,
  type WalkthroughLayoutMode,
  WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
  WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
  WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
} from "./app/onboardingWalkthroughLayout";
import { CALLOUT_LANE_WIDTH } from "./app/onboardingCalloutLayout";
import {
  isWalkthroughCompactPreviewStep,
  WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX,
  WALKTHROUGH_REMINDERS_STEP_INDEX,
} from "./app/onboardingWalkthroughSteps";
import {
  frameToLogPayload,
  logWalkthroughLayout,
} from "./app/walkthroughLayoutLog";
import {
  captureWalkthroughPreSessionSnapshot,
  stabilizeWalkthroughRestoreFrame,
  type WalkthroughPreSessionSnapshot,
} from "./app/walkthroughSessionSnapshot";
import { detectClientTxt, loadBuildInfo, loadSettings } from "./api/tauri";
import { clampOpacity, useOverlayData } from "./app/useOverlayData";
import { clampCompactAreaHintDurationMs } from "./app/overlayState";
import { isCompactModeActive } from "./app/compactWindowMode";
import { isBallOuterSize } from "./app/compactBallWindow";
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
import { getCurrentWindow } from "@tauri-apps/api/window";
import { appLog } from "./shared/appLog";
import { CardStack, useCardStack } from "./cards";
import {
  CompactAreaToastView,
  type CompactAreaToastData,
} from "./components/CompactAreaToastView";
import { ClientTxtHealthIndicator } from "./components/ClientTxtHealthIndicator";
import { OverlayHotkeyConflictBanner } from "./components/OverlayHotkeyConflictBanner";
import { OnboardingCompactPreview } from "./components/OnboardingCompactPreview";
import {
  OnboardingWalkthroughCallout,
  OnboardingWalkthroughOverlay,
} from "./components/OnboardingWalkthrough";
import { SettingsPanel } from "./components/SettingsPanel";
import { WindowControls } from "./components/WindowControls";
import { ReminderStack, useReminders } from "./reminders";
import { isOverlayHotkeyConflict } from "./utils/hotkeyFormat";
import { displayableRewards } from "./utils/rewardDisplay";
import { ensureSupportedBuild } from "./utils/buildSchema";
import type { AppSettings, AreaEvent, BuildInfo } from "./types";
import { useTranslation } from "react-i18next";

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
  const rewards = displayableRewards(area.rewards);
  const hasDisplayableHint =
    area.hasCustomHint || extraHint.length > 0 || settings.showWhenNoHint;

  if (!hasDisplayableHint) {
    return null;
  }

  return {
    key: areaEventKey(area),
    area: area.area,
    isTown: area.isTown,
    areaLevel: area.areaLevel,
    hint,
    extraHint,
    rewards,
  };
}

export default function App() {
  const { t } = useTranslation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [walkthroughDismissed, setWalkthroughDismissed] = useState(false);
  const [walkthroughReplay, setWalkthroughReplay] = useState(false);
  const [walkthroughPrimed, setWalkthroughPrimed] = useState(false);
  const [walkthroughBootstrapReady, setWalkthroughBootstrapReady] = useState(false);
  const [demoBuildInfo, setDemoBuildInfo] = useState<BuildInfo | null>(null);
  const [walkthroughLayoutKey, setWalkthroughLayoutKey] = useState(0);
  const [walkthroughOverlayWidth, setWalkthroughOverlayWidth] = useState(
    WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
  );
  const walkthroughSnapshotRef = useRef<WalkthroughPreSessionSnapshot | null>(
    null,
  );
  const walkthroughLayoutModeRef = useRef<WalkthroughLayoutMode | null>(null);
  const walkthroughLayoutRequestRef = useRef(0);
  const walkthroughOverlayLayoutCacheRef = useRef<{
    width: number;
    height: number;
  } | null>(null);
  const [isCompact, setIsCompact] = useState(false);
  const [compactAreaToast, setCompactAreaToast] =
    useState<CompactAreaToastData | null>(null);
  const [hintLayout, setHintLayout] = useState<HintLayoutState | null>(null);
  const overlayDevLogLines = useOverlayDevLogLines();

  useEffect(() => {
    appLog.debug("overlay-ui-app", "mount");
  }, []);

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
  const prevWalkthroughActiveRef = useRef(false);
  const walkthroughBootstrapPendingRef = useRef(false);
  const walkthroughExitingRef = useRef(false);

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
    applyLastArea,
    switchProfile,
    setProfileBuildFile,
    dismissBuildFileWarning,
    dismissHotkeyConflict,
    saveOverlayHotkeySettings,
    saveSettings,
    settingsFileMissing,
  } = useOverlayData();

  const walkthroughRequested =
    !walkthroughDismissed &&
    (settingsFileMissing || walkthroughReplay);
  const walkthroughSessionActive = walkthroughRequested && walkthroughPrimed;
  const walkthroughCompactPreview =
    walkthroughSessionActive && isWalkthroughCompactPreviewStep(walkthroughStep);
  const walkthroughOverlayMode =
    walkthroughSessionActive && !walkthroughCompactPreview && !isCompact;

  useEffect(() => {
    if (!walkthroughSessionActive) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const loaded = await loadBuildInfo(ONBOARDING_SAMPLE_BUILD_FILE);
      if (!cancelled) {
        try {
          setDemoBuildInfo(loaded ? ensureSupportedBuild(loaded) : null);
        } catch (error) {
          appLog.warn("build-i030-09", "demo.unsupportedSchema", {
            error: error instanceof Error ? error.message : String(error),
          });
          setDemoBuildInfo(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [walkthroughSessionActive]);

  const onboardingSampleCharacter = useMemo(
    () => getOnboardingSampleCharacter(t),
    [t],
  );
  const onboardingSampleArea = useMemo(
    () => getOnboardingSampleArea(t),
    [t],
  );
  const onboardingSampleCompactToast = useMemo(
    () => getOnboardingSampleCompactToast(t),
    [t],
  );
  const onboardingSampleClientTxtWarning = useMemo(
    () => getOnboardingSampleClientTxtWarning(t),
    [t],
  );
  const onboardingSampleBuildWarning = useMemo(
    () => getOnboardingSampleBuildWarning(t),
    [t],
  );
  const displayCharacter = walkthroughSessionActive
    ? onboardingSampleCharacter
    : character;
  const displayBuildInfo = walkthroughSessionActive ? demoBuildInfo : buildInfo;
  const displayLastArea = useMemo(() => {
    if (!walkthroughSessionActive) {
      return lastArea;
    }
    if (!demoBuildInfo) {
      return null;
    }
    return withOnboardingExtraHint(demoBuildInfo, onboardingSampleArea, t);
  }, [walkthroughSessionActive, demoBuildInfo, lastArea, onboardingSampleArea, t]);
  const displayProfilesState = walkthroughSessionActive
    ? buildOnboardingSampleProfilesState(
        ONBOARDING_SAMPLE_BUILD_FILE,
        onboardingSampleCharacter.className,
        onboardingSampleCharacter.level,
      )
    : profilesState;
  const displayClientTxtHealth = walkthroughSessionActive
    ? ONBOARDING_SAMPLE_CLIENT_TXT_HEALTH
    : clientTxtHealth;
  const displayWatcherStatusView = walkthroughSessionActive
    ? ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW
    : watcherStatusView;
  const displaySettings = walkthroughSessionActive
    ? { ...settings, clientTxtPath: ONBOARDING_SAMPLE_CLIENT_TXT_PATH }
    : settings;
  const displayBuildFileWarning = walkthroughSessionActive
    ? null
    : buildFileWarning;
  const effectiveSettingsOpen = walkthroughSessionActive ? false : settingsOpen;

  const handleWalkthroughStepChange = useCallback((nextIndex: number) => {
    setSettingsOpen(false);
    setWalkthroughStep(nextIndex);
  }, []);

  const restartWalkthrough = useCallback(() => {
    logWalkthroughLayout("restartWalkthrough requested");
    setSettingsOpen(false);
    walkthroughBootstrapPendingRef.current = true;
    void (async () => {
      walkthroughSnapshotRef.current =
        await captureWalkthroughPreSessionSnapshot(isCompact);
      setWalkthroughReplay(true);
      setWalkthroughDismissed(false);
      setWalkthroughStep(0);
      setWalkthroughPrimed(true);
    })();
  }, [isCompact]);

  const logSettingsGeometry = useCallback(async (label: string) => {
    try {
      const saved = await loadSettings();
      logWalkthroughLayout(label, {
        windowState: saved.windowState ?? null,
        compactMode: saved.compactMode,
        compactBallState: saved.compactBallState ?? null,
      });
    } catch (error) {
      logWalkthroughLayout(`${label} failed`, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);

  const restorePreWalkthroughLayout = useCallback(async () => {
    const snapshot = walkthroughSnapshotRef.current;
    if (!snapshot) {
      const current = await readWindowFrame();
      logWalkthroughLayout("restore skipped: snapshot missing", {
        current: frameToLogPayload(current),
      });
      return;
    }
    logWalkthroughLayout("restore begin", {
      snapshot: frameToLogPayload(snapshot.frame),
      wasCompact: snapshot.wasCompact,
    });
    walkthroughSnapshotRef.current = null;
    walkthroughLayoutModeRef.current = null;
    walkthroughOverlayLayoutCacheRef.current = null;
    await restoreWalkthroughWindowLayout(snapshot.frame);
    await setCompactWindowMode(snapshot.wasCompact);
    setIsCompact(snapshot.wasCompact);
    const targetFrame = await readWindowFrame();
    logWalkthroughLayout("restore after setSize/setPosition", {
      target: frameToLogPayload(targetFrame),
    });
    await stabilizeWalkthroughRestoreFrame(targetFrame, "restore pass 1");
    await cancelPendingWindowStateSaves();
    await stabilizeWalkthroughRestoreFrame(targetFrame, "restore pass 2");
    await cancelPendingWindowStateSaves();
    logWalkthroughLayout("restore compact mode set", {
      wasCompact: snapshot.wasCompact,
    });
    await persistOverlayWindowState();
    await cancelPendingWindowStateSaves();
    const afterPersist = await readWindowFrame();
    await logSettingsGeometry("restore after persistOverlayWindowState");
    logWalkthroughLayout("restore complete", {
      actual: frameToLogPayload(afterPersist),
    });
  }, [logSettingsGeometry]);

  const finishWalkthrough = useCallback(async () => {
    logWalkthroughLayout("finishWalkthrough begin");
    walkthroughExitingRef.current = true;
    walkthroughBootstrapPendingRef.current = true;
    await logSettingsGeometry("finish before restore settings");
    const currentBeforeRestore = await readWindowFrame();
    logWalkthroughLayout("finish current window before restore", {
      frame: frameToLogPayload(currentBeforeRestore),
      snapshot: frameToLogPayload(walkthroughSnapshotRef.current?.frame ?? null),
    });
    let clientTxtPath = settings.clientTxtPath;
    try {
      const detected = await detectClientTxt();
      if (detected) {
        clientTxtPath = detected;
      }
    } catch {
      // keep existing path when detect fails
    }
    setSettingsOpen(false);
    const postDismissTarget = walkthroughSnapshotRef.current
      ? {
          frame: walkthroughSnapshotRef.current.frame,
          wasCompact: walkthroughSnapshotRef.current.wasCompact,
        }
      : null;
    await restorePreWalkthroughLayout();
    await logSettingsGeometry("finish after restore before saveSettings");
    const saved = await saveSettings({
      ...settings,
      clientTxtPath,
    });
    await logSettingsGeometry("finish after saveSettings");
    setWalkthroughStep(0);
    walkthroughLayoutModeRef.current = null;
    walkthroughOverlayLayoutCacheRef.current = null;
    setWalkthroughDismissed(true);
    setWalkthroughReplay(false);
    setWalkthroughPrimed(false);
    setWalkthroughBootstrapReady(false);
    if (postDismissTarget) {
      await stabilizeWalkthroughRestoreFrame(
        postDismissTarget.frame,
        "finish post-dismiss refit",
      );
      await persistOverlayWindowState();
      await cancelPendingWindowStateSaves();
    }
    await setWalkthroughSessionActive(false);
    await cancelPendingWindowStateSaves();
    walkthroughExitingRef.current = false;
    walkthroughBootstrapPendingRef.current = false;
    const finalFrame = await readWindowFrame();
    logWalkthroughLayout("finishWalkthrough end", {
      saved,
      frame: frameToLogPayload(finalFrame),
    });
    if (!saved && settings.devMode) {
      appendOverlayDevLog("walkthrough ended but save_settings failed");
    }
  }, [logSettingsGeometry, restorePreWalkthroughLayout, saveSettings, settings]);

  useEffect(() => {
    if (!walkthroughRequested) {
      setWalkthroughPrimed(false);
      setWalkthroughBootstrapReady(false);
      return;
    }
    if (walkthroughPrimed || walkthroughSnapshotRef.current) {
      if (!walkthroughPrimed) {
        setWalkthroughPrimed(true);
      }
      return;
    }

    logWalkthroughLayout("session priming snapshot");
    walkthroughBootstrapPendingRef.current = true;
    let cancelled = false;
    void (async () => {
      walkthroughSnapshotRef.current =
        await captureWalkthroughPreSessionSnapshot(isCompact);
      if (cancelled) {
        walkthroughBootstrapPendingRef.current = false;
        return;
      }
      logWalkthroughLayout("session primed", {
        frame: frameToLogPayload(walkthroughSnapshotRef.current.frame),
        wasCompact: isCompact,
      });
      setWalkthroughPrimed(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [walkthroughRequested, walkthroughPrimed, isCompact]);

  useEffect(() => {
    const entering =
      walkthroughSessionActive && !prevWalkthroughActiveRef.current;
    prevWalkthroughActiveRef.current = walkthroughSessionActive;

    if (!entering) {
      return;
    }

    logWalkthroughLayout("session entering");
    walkthroughBootstrapPendingRef.current = true;
    setWalkthroughBootstrapReady(false);
    let cancelled = false;
    void (async () => {
      await setWalkthroughSessionActive(true);
      if (cancelled) {
        logWalkthroughLayout("session enter cancelled before bootstrap");
        return;
      }
      await logSettingsGeometry("session enter settings before bootstrap");
      setWalkthroughOverlayWidth(WALKTHROUGH_INITIAL_OVERLAY_WIDTH);
      await bootstrapWalkthroughWindowLayout();
      if (cancelled) {
        return;
      }
      walkthroughBootstrapPendingRef.current = false;
      setWalkthroughBootstrapReady(true);
      const afterBootstrap = await readWindowFrame();
      logWalkthroughLayout("session after bootstrapWalkthroughWindowLayout", {
        frame: frameToLogPayload(afterBootstrap),
      });
    })();

    return () => {
      cancelled = true;
      logWalkthroughLayout("session enter effect cleanup");
    };
  }, [logSettingsGeometry, walkthroughSessionActive]);

  const handleLastAreaUpdated = useCallback(
    (area: AreaEvent) => {
      applyLastArea(area);
      syncAreaCompletions();
    },
    [applyLastArea, syncAreaCompletions],
  );

  const cardStack = useCardStack({
    settingsOpen: effectiveSettingsOpen,
    walkthroughMode: walkthroughOverlayMode,
    walkthroughPreviewGearId: ONBOARDING_SAMPLE_EXPAND_GEAR_ID,
    profileKey:
      displayProfilesState?.activeProfileName ?? displayCharacter?.name ?? "",
    isCompact,
    lastArea: displayLastArea,
    buildInfo: displayBuildInfo,
    character: displayCharacter,
    devMode: settings.devMode,
    onLastAreaUpdated: handleLastAreaUpdated,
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
    displayProfilesState?.activeProfileName ?? displayCharacter?.name ?? "",
    displayCharacter,
    flaskReminderConfigs,
    gemReminderConfigs,
  );

  useEffect(() => {
    if (
      !walkthroughSessionActive ||
      !demoBuildInfo ||
      !walkthroughBootstrapReady ||
      walkthroughExitingRef.current ||
      walkthroughBootstrapPendingRef.current
    ) {
      return;
    }

    const mode = getWalkthroughLayoutMode(walkthroughStep);
    const prevMode = walkthroughLayoutModeRef.current;
    const requestId = walkthroughLayoutRequestRef.current + 1;
    walkthroughLayoutRequestRef.current = requestId;
    let cancelled = false;

    const completeLayout = () => {
      if (!cancelled && walkthroughLayoutRequestRef.current === requestId) {
        walkthroughLayoutModeRef.current = mode;
        setWalkthroughLayoutKey((current) => current + 1);
      }
    };

    if (mode === prevMode && mode === "overlay") {
      return;
    }

    const enteringCompact = isWalkthroughCompactLayoutMode(mode);
    const leavingCompact =
      prevMode != null && isWalkthroughCompactLayoutMode(prevMode);

    if (enteringCompact && leavingCompact) {
      walkthroughLayoutModeRef.current = mode;
      return;
    }

    if (enteringCompact) {
      void (async () => {
        await applyWalkthroughCompactPreviewLayout();
        completeLayout();
      })();
      return () => {
        cancelled = true;
      };
    }

    const cached = walkthroughOverlayLayoutCacheRef.current;
    if (cached && leavingCompact) {
      setWalkthroughOverlayWidth(cached.width);
      void (async () => {
        await applyWalkthroughOverlayLayoutCached(cached.width, cached.height);
        completeLayout();
      })();
      return () => {
        cancelled = true;
      };
    }

    cardStack.refitForWalkthrough();
    void (async () => {
      const measured = await fitWalkthroughWindowAfterLayout(
        cardStack.applyWalkthroughNaturalPanelHeights,
        setWalkthroughOverlayWidth,
      );
      if (cancelled || walkthroughLayoutRequestRef.current !== requestId) {
        return;
      }
      walkthroughOverlayLayoutCacheRef.current = {
        width: measured.width,
        height: measured.height,
      };
      completeLayout();
    })();
    return () => {
      cancelled = true;
    };
  }, [
    walkthroughSessionActive,
    walkthroughBootstrapReady,
    demoBuildInfo,
    walkthroughStep,
    cardStack.applyWalkthroughNaturalPanelHeights,
    cardStack.refitForWalkthrough,
  ]);

  useEffect(() => {
    if (!settings.devMode) {
      clearOverlayDevLog();
      return;
    }

    appendOverlayDevLog("Dev mode enabled");
    void (async () => {
      try {
        const frame = await readWindowFrame();
        appendOverlayDevLog("startup window frame", {
          x: frame.position.x,
          y: frame.position.y,
          width: frame.size.width,
          height: frame.size.height,
        });
      } catch (error) {
        appendOverlayDevLog("startup window frame read failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    })();
  }, [settings.devMode]);

  useEffect(() => {
    if (isCompact || walkthroughSessionActive || settings.compactMode) {
      return;
    }
    void normalizeOverlayWindowAtStartup();
  }, [isCompact, walkthroughSessionActive, settings.compactMode]);

  useEffect(() => {
    if (walkthroughSessionActive) {
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unlistenPromise = getCurrentWindow().onMoved(() => {
      if (timer) {
        clearTimeout(timer);
      }
      const compactActive = isCompact || isCompactModeActive();
      appLog.debug("overlay-ui-compact","drag.moved", { compact: compactActive });
      timer = setTimeout(() => {
        if (cancelled || isRestoringFromBallRef.current) {
          appLog.debug("overlay-ui-compact","nudge.skipped", {
            cancelled,
            restoring: isRestoringFromBallRef.current,
          });
          return;
        }
        appLog.debug("overlay-ui-compact","nudge.scheduled", { compact: compactActive });
        void nudgeOverlayWindowIntoWorkArea(compactActive, FLOATING_BALL_SIZE);
      }, 350);
    });

    return () => {
      cancelled = true;
      if (timer) {
        clearTimeout(timer);
      }
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [isCompact, walkthroughSessionActive]);

  useEffect(() => {
    if (compactSessionRestoredRef.current || !settings.compactMode) {
      return;
    }
    compactSessionRestoredRef.current = true;

    void (async () => {
      const frame = await loadPersistedOverlayWindowFrame();
      const anchorOffset = settings.compactOverlayAnchorOffset;
      const ballState = settings.compactBallState;
      const scaleFactor = await getCurrentWindow().scaleFactor();
      const validBall =
        ballState != null &&
        isBallOuterSize(
          ballState.width,
          ballState.height,
          FLOATING_BALL_SIZE,
          scaleFactor,
        );

      if (frame && anchorOffset) {
        savedWindowStateRef.current = {
          frame,
          anchorOffset,
        };
      }

      if (!validBall) {
        appLog.debug("overlay-ui-compact","compact-session.restore-skipped", {
          ballState: ballState ?? null,
          reason: "invalid-ball-frame",
        });
        await setCompactWindowMode(false);
        return;
      }

      await setCompactWindowMode(true);
      setIsCompact(true);
      appLog.debug("overlay-ui-compact","compact-session.restore", {
        ballState,
        anchorOffset: anchorOffset ?? null,
        savedOverlayFrame: frame ?? null,
      });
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
    cardStack.onManualWindowResizeStart();
    await startOverlayResizeDragging();
  };

  const minimizeToFloatingBall = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const buttonRect = event.currentTarget.getBoundingClientRect();
    const anchorClientX = buttonRect.left + buttonRect.width / 2;
    const anchorClientY = buttonRect.top + buttonRect.height / 2;
    appLog.debug("overlay-ui-compact","minimize.button", {
      buttonRect: {
        left: buttonRect.left,
        top: buttonRect.top,
        width: buttonRect.width,
        height: buttonRect.height,
      },
      anchorClient: { x: anchorClientX, y: anchorClientY },
    });

    setCompactAreaToast(null);
    setHintLayout(null);
    hintExpandedRef.current = false;
    hintPlacementRef.current = DEFAULT_FLOATING_HINT_PLACEMENT;
    try {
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
    } catch (error) {
      debugCompactMode(settings.devMode, "minimize to floating ball failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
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
    const unlistenPromise = onOverlayHotkeyVisible(async ({ compact }) => {
      if (cancelled) {
        return;
      }
      await setCompactWindowMode(compact);
      setIsCompact(compact);
      if (compact) {
        return;
      }
      setCompactAreaToast(null);
      setHintLayout(null);
      hintExpandedRef.current = false;
      savedWindowStateRef.current = null;
    });
    return () => {
      cancelled = true;
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const startMove = (event: MouseEvent<HTMLElement>) => {
    if (!event.altKey || !event.ctrlKey) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    void startOverlayDragging();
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
      appLog.debug("overlay-ui-compact","drag.begin", {
        pointerId: event.pointerId,
        compact: isCompact,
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

  const showOverlayToolbar = !effectiveSettingsOpen;
  const showReminderRegion =
    !effectiveSettingsOpen &&
    ((!walkthroughSessionActive && reminders.length > 0) ||
      (walkthroughSessionActive &&
        walkthroughStep === WALKTHROUGH_REMINDERS_STEP_INDEX));
  const showHotkeyConflict =
    !walkthroughSessionActive &&
    !effectiveSettingsOpen &&
    !hotkeyConflictDismissed &&
    isOverlayHotkeyConflict(overlayHotkeyStatus);
  const characterAscendency =
    displayBuildInfo?.character?.ascendancies.find(Boolean);

  const panelStyle = {
    "--panel-alpha": String(clampOpacity(settings.opacity)),
  } as CSSProperties & Record<"--panel-alpha", string>;

  const walkthroughCompactTargetHeight = walkthroughCompactPreview
    ? WALKTHROUGH_COMPACT_LAYOUT_HEIGHT
    : null;

  const walkthroughShellStyle = walkthroughSessionActive
    ? ({
        ...panelStyle,
        "--walkthrough-overlay-width": `${
          walkthroughCompactPreview
            ? WALKTHROUGH_COMPACT_PREVIEW_WIDTH
            : walkthroughOverlayWidth
        }px`,
        "--walkthrough-callout-lane-width": `${CALLOUT_LANE_WIDTH}px`,
        ...(walkthroughCompactTargetHeight != null
          ? {
              "--walkthrough-compact-target-height": `${walkthroughCompactTargetHeight}px`,
            }
          : {}),
      } as CSSProperties &
        Record<
          | "--walkthrough-overlay-width"
          | "--walkthrough-callout-lane-width"
          | "--walkthrough-compact-target-height",
          string
        >)
    : panelStyle;

  const overlayBody = (
    <>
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
            <div
              className="overflow-menu-bar"
              data-walkthrough-target="toolbar"
            >
              <div className="overflow-menu-bar__leading">
                <ClientTxtHealthIndicator
                  health={displayClientTxtHealth}
                  onOpenDiagnostics={
                    displayClientTxtHealth.isActionRequired &&
                      !walkthroughSessionActive
                      ? openSettingsPanel
                      : undefined
                  }
                />
                {displayCharacter && (
                  <div className="overflow-menu-bar__character">
                    <strong>{displayCharacter.name}</strong>
                    <span>{displayCharacter.className}</span>
                    {characterAscendency && <span>{characterAscendency}</span>}
                    <span>Lv {displayCharacter.level}</span>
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
                      ? t("header.smartResizeOn")
                      : t("header.smartResizeOff")
                  }
                  aria-label={
                    cardStack.smartResizeEnabled
                      ? t("header.smartResizeOn")
                      : t("header.smartResizeOff")
                  }
                  aria-pressed={cardStack.smartResizeEnabled}
                >
                  &#8597;
                </button>
                <button
                  type="button"
                  className="chrome-btn"
                  data-walkthrough-target="settings-btn"
                  onClick={openSettingsPanel}
                  title={t("header.settingsTooltip")}
                  aria-label={t("header.settingsTooltip")}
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
          {showReminderRegion && (
            <div
              className="walkthrough-alerts-region"
              data-walkthrough-target="reminders-alerts"
            >
              {walkthroughSessionActive &&
                walkthroughStep === WALKTHROUGH_REMINDERS_STEP_INDEX && (
                  <>
                    <div
                      className="onboarding-demo-alert onboarding-demo-alert--client-txt"
                      role="note"
                    >
                      {onboardingSampleClientTxtWarning}
                    </div>
                    <div className="onboarding-demo-alert" role="note">
                      {onboardingSampleBuildWarning}
                    </div>
                  </>
                )}
              {reminders.length > 0 &&
                (!walkthroughSessionActive ||
                  walkthroughStep === WALKTHROUGH_REMINDERS_STEP_INDEX) && (
                  <ReminderStack
                    reminders={reminders}
                    onDismissFlask={dismissFlaskReminder}
                    onDismissGem={dismissGemReminder}
                  />
                )}
            </div>
          )}
          {effectiveSettingsOpen ? (
            <SettingsPanel
              settings={displaySettings}
              buildFiles={buildFiles}
              buildFileWarning={buildFileWarning}
              clientTxtHealth={displayClientTxtHealth}
              watcherStatusView={displayWatcherStatusView}
              profilesState={displayProfilesState}
              error={error}
              hotkeyStatus={overlayHotkeyStatus}
              onSaveHotkey={saveOverlayHotkeySettings}
              onSave={(next) => {
                void handleSaveSettings(next);
              }}
              onSaveLanguage={async (locale) => {
                await saveSettings({ ...settings, locale });
              }}
              onClose={() => {
                if (walkthroughSessionActive) {
                  return;
                }
                setSettingsOpen(false);
              }}
              onRestartWalkthrough={
                walkthroughSessionActive ? undefined : restartWalkthrough
              }
              onProfileChange={switchProfile}
              onProfileBuildChange={setProfileBuildFile}
            />
          ) : (
            <>
              {displayBuildFileWarning && (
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
                      <h3 id="build-warning-title">{t("app.buildWarningTitle")}</h3>
                      <button
                        type="button"
                        className="chrome-btn chrome-btn--close"
                        onClick={dismissBuildFileWarning}
                        title={t("app.closeButton")}
                        aria-label={t("app.closeButton")}
                      >
                        ×
                      </button>
                    </div>
                    <p className="confirm-dialog__message">
                      {displayBuildFileWarning}
                    </p>
                    <div className="confirm-dialog__actions">
                      <button type="button" onClick={openSettingsPanel}>
                        {t("app.openSettings")}
                      </button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={dismissBuildFileWarning}
                      >
                        {t("app.acknowledge")}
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
            title={t("header.resizeWindow")}
            aria-label={t("header.resizeWindow")}
          />
        </>
      )}
    </>
  );

  if (isCompact && !walkthroughSessionActive) {
    return (
      <div className="app app--compact" onMouseDownCapture={startMove} style={panelStyle}>
        {overlayBody}
      </div>
    );
  }

  if (walkthroughSessionActive) {
    return (
      <div
        className={[
          "app-shell",
          "app-shell--walkthrough",
          walkthroughCompactPreview ? "app-shell--walkthrough-compact" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={walkthroughShellStyle}
        onMouseDownCapture={startMove}
      >
        <div className="app-shell__overlay-pane">
          {walkthroughCompactPreview ? (
            <div
              className="app app--walkthrough-compact-preview"
              style={panelStyle}
            >
              <OnboardingCompactPreview
                showHint={
                  walkthroughStep === WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX
                }
                toast={onboardingSampleCompactToast}
              />
            </div>
          ) : (
            <div className="app app--walkthrough-body" style={panelStyle}>
              {overlayBody}
            </div>
          )}
          {demoBuildInfo ? (
            <OnboardingWalkthroughOverlay
              stepIndex={walkthroughStep}
              layoutRefreshKey={walkthroughLayoutKey}
            />
          ) : null}
        </div>
        {demoBuildInfo ? (
          <OnboardingWalkthroughCallout
            stepIndex={walkthroughStep}
            layoutRefreshKey={walkthroughLayoutKey}
            onStepChange={handleWalkthroughStepChange}
            onExit={() => void finishWalkthrough()}
            onFinish={() => void finishWalkthrough()}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="app" onMouseDownCapture={startMove} style={panelStyle}>
      {overlayBody}
    </div>
  );
}
