import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getOverlayHotkeyStatus,
  listBuildFiles,
  listProfiles,
  loadBuildInfo,
  loadCharacter,
  loadFlaskReminders,
  loadGemReminders,
  loadSettings,
  settingsFileExists,
  onAreaChanged,
  onBuildChanged,
  onBuildFilesChanged,
  onCharacterChanged,
  onClientLogLine,
  onClientTxtActivity,
  onCollectionTasksChanged,
  onLocaleChanged,
  onOverlayHotkeyStatusChanged,
  onProfileChanged,
  onWatcherStatus,
  reloadAreaHints,
  saveSettings as saveAppSettings,
  setActiveProfileBuildFile,
  startBuildWatcher,
  startWatcher,
  stopBuildWatcher,
  stopWatcher,
  switchProfile as switchAppProfile,
} from "../api/tauri";
import {
  DEFAULT_SETTINGS,
  clampCompactAreaHintDurationMs,
  clampOpacity,
  shouldShowArea,
} from "./overlayState";
import {
  formatMissingBuildWarning,
  resolveProfileBuildContext,
} from "./profileBuild";
import {
  deriveClientTxtHealth,
  deriveWatcherStatusView,
} from "./watcherStatusView";
import { useDevProcessStats } from "./useDevProcessStats";
import { useCollectionTaskSync } from "./useCollectionTaskSync";
import type {
  AreaEvent,
  AppSettings,
  BuildInfo,
  CharacterInfo,
  ClientLogEvent,
  FlaskReminderConfig,
  GemReminderConfig,
  OverlayHotkeyStatus,
  ProfilesState,
  WatcherStatus,
} from "../types";
import { ensureSupportedBuild } from "../utils/buildSchema";
import { appLog } from "../shared/appLog";

export { clampOpacity } from "./overlayState";

const RUNNING_WATCHER_STATUS: WatcherStatus = {
  state: "running",
  message: "running",
};

export function useOverlayData() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [lastArea, setLastArea] = useState<AreaEvent | null>(null);
  const [buildInfo, setBuildInfo] = useState<BuildInfo | null>(null);
  const [character, setCharacter] = useState<CharacterInfo | null>(null);
  const [profilesState, setProfilesState] = useState<ProfilesState | null>(null);
  const [clientLines, setClientLines] = useState<ClientLogEvent[]>([]);
  const [buildFiles, setBuildFiles] = useState<string[]>([]);
  const [flaskReminderConfigs, setFlaskReminderConfigs] = useState<
    FlaskReminderConfig[]
  >([]);
  const [gemReminderConfigs, setGemReminderConfigs] = useState<
    GemReminderConfig[]
  >([]);
  const [watcherStatus, setWatcherStatus] = useState<WatcherStatus>({
    state: "stopped",
    message: "stopped",
  });
  const [watcherStartError, setWatcherStartError] = useState<string | null>(null);
  const [sessionAreaEvent, setSessionAreaEvent] = useState<AreaEvent | null>(null);
  const [sessionCharacterEvent, setSessionCharacterEvent] = useState<CharacterInfo | null>(
    null,
  );
  const [healthClockMs, setHealthClockMs] = useState(() => Date.now());
  const [lastClientLogAtMs, setLastClientLogAtMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buildFileWarning, setBuildFileWarning] = useState<string | null>(null);
  const [overlayHotkeyStatus, setOverlayHotkeyStatus] =
    useState<OverlayHotkeyStatus | null>(null);
  const [hotkeyConflictDismissed, setHotkeyConflictDismissed] = useState(false);
  const [settingsFileMissing, setSettingsFileMissing] = useState(false);
  const [collectionTasksRevision, setCollectionTasksRevision] = useState(0);
  const processStats = useDevProcessStats(settings.devMode);
  const syncAreaCompletions = useCollectionTaskSync(setLastArea);
  const bootstrapDoneRef = useRef(false);
  const lastAppliedBuildRef = useRef<string | null>(null);

  const profileBuildContext = useMemo(
    () =>
      resolveProfileBuildContext(
        profilesState?.activeBuildFile ?? "",
        buildFiles,
      ),
    [profilesState?.activeBuildFile, buildFiles],
  );

  const applyEffectiveBuild = useCallback(async (effectiveBuildFile: string) => {
    if (lastAppliedBuildRef.current === effectiveBuildFile) {
      return;
    }
    lastAppliedBuildRef.current = effectiveBuildFile;
    await reloadAreaHints(effectiveBuildFile);
    if (!effectiveBuildFile) {
      setBuildInfo(null);
      return;
    }
    try {
      const loaded = await loadBuildInfo(effectiveBuildFile);
      setBuildInfo(loaded ? ensureSupportedBuild(loaded) : null);
    } catch (error) {
      appLog.warn("build-i030-09", "load.unsupportedSchema", {
        file: effectiveBuildFile,
        error: error instanceof Error ? error.message : String(error),
      });
      setBuildInfo(null);
    }
  }, []);

  useEffect(() => {
    const unlisten = onWatcherStatus(setWatcherStatus);
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHealthClockMs(Date.now());
    }, 5_000);
    return () => {
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const unlisten = onOverlayHotkeyStatusChanged((status) => {
      setOverlayHotkeyStatus(status);
      if (status.enabled && status.registered) {
        setHotkeyConflictDismissed(false);
      }
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const unlisten = onClientTxtActivity((activity) => {
      const parsed = Date.parse(activity.timestamp);
      setLastClientLogAtMs(Number.isNaN(parsed) ? Date.now() : parsed);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const [settingsFilePresent, loadedSettings, loadedCharacter, loadedProfiles] =
          await Promise.all([
            settingsFileExists(),
            loadSettings(),
            loadCharacter(),
            listProfiles(),
          ]);
        setSettingsFileMissing(!settingsFilePresent);
        const [builds, loadedFlaskReminders, loadedGemReminders] =
          await Promise.all([
            listBuildFiles(),
            loadFlaskReminders(),
            loadGemReminders(),
          ]);
        const nextSettings = {
          ...DEFAULT_SETTINGS,
          ...loadedSettings,
          opacity: clampOpacity(loadedSettings.opacity),
          compactAreaHintDurationMs: clampCompactAreaHintDurationMs(
            loadedSettings.compactAreaHintDurationMs,
          ),
        };
        const bootstrapBuild = resolveProfileBuildContext(
          loadedProfiles.activeBuildFile,
          builds,
        );
        await applyEffectiveBuild(bootstrapBuild.effectiveBuildFile);
        setBuildFiles(builds);
        setFlaskReminderConfigs(loadedFlaskReminders);
        setGemReminderConfigs(loadedGemReminders);
        setSettings(nextSettings);
        setCharacter(loadedCharacter);
        setProfilesState(loadedProfiles);
        setBuildFileWarning(
          bootstrapBuild.missingBuildFile
            ? formatMissingBuildWarning(bootstrapBuild.missingBuildFile)
            : null,
        );
        try {
          setOverlayHotkeyStatus(await getOverlayHotkeyStatus());
        } catch {
          // hotkey status optional at bootstrap
        }
        bootstrapDoneRef.current = true;
        appLog.info("overlay-ui-app", "bootstrap.complete", {
          profile: loadedProfiles.activeProfileName,
          buildFile: bootstrapBuild.effectiveBuildFile,
          watcherPath: nextSettings.clientTxtPath || null,
        });
        if (settingsFilePresent && nextSettings.clientTxtPath) {
          try {
            const initialArea = await startWatcher(
              nextSettings.clientTxtPath,
              nextSettings.devMode,
            );
            setWatcherStartError(null);
            setWatcherStatus(RUNNING_WATCHER_STATUS);
            setLastClientLogAtMs(null);
            setSessionAreaEvent(initialArea);
            setSessionCharacterEvent(null);
            if (initialArea && shouldShowArea(initialArea, nextSettings.showWhenNoHint)) {
              setLastArea(initialArea);
            }
          } catch (e) {
            setWatcherStartError(String(e));
          }
        }
      } catch (e) {
        appLog.error("overlay-ui-app", "bootstrap.failed", { error: String(e) });
        console.error("[poe2-overlay] overlay bootstrap failed:", e);
        setError(String(e));
        setWatcherStatus({ state: "stopped", message: String(e) });
      }
    })();
  }, [applyEffectiveBuild]);

  useEffect(() => {
    if (!bootstrapDoneRef.current) {
      return;
    }
    setBuildFileWarning(
      profileBuildContext.missingBuildFile
        ? formatMissingBuildWarning(profileBuildContext.missingBuildFile)
        : null,
    );
    void applyEffectiveBuild(profileBuildContext.effectiveBuildFile);
  }, [
    applyEffectiveBuild,
    profileBuildContext.effectiveBuildFile,
    profileBuildContext.missingBuildFile,
  ]);

  useEffect(() => {
    void startBuildWatcher(profileBuildContext.effectiveBuildFile);
    return () => {
      void stopBuildWatcher();
    };
  }, [profileBuildContext.effectiveBuildFile]);

  useEffect(() => {
    const unlistenBuildChanged = onBuildChanged((payload) => {
      const activeBuildFile = profileBuildContext.activeBuildFile;
      if (!activeBuildFile || payload.buildFile !== activeBuildFile) {
        return;
      }
      void (async () => {
        try {
          const [loaded] = await Promise.all([
            loadBuildInfo(profileBuildContext.effectiveBuildFile),
            reloadAreaHints(profileBuildContext.effectiveBuildFile),
          ]);
          setBuildInfo(loaded ? ensureSupportedBuild(loaded) : null);
        } catch (error) {
          appLog.warn("build-i030-09", "load.unsupportedSchema", {
            file: profileBuildContext.effectiveBuildFile,
            error: error instanceof Error ? error.message : String(error),
          });
          setBuildInfo(null);
        }
      })();
    });
    const unlistenBuildFiles = onBuildFilesChanged((files) => {
      setBuildFiles(files);
    });
    return () => {
      void unlistenBuildChanged.then((fn) => fn());
      void unlistenBuildFiles.then((fn) => fn());
    };
  }, [
    profileBuildContext.activeBuildFile,
    profileBuildContext.effectiveBuildFile,
  ]);

  useEffect(() => {
    const unlisten = onAreaChanged((payload) => {
      appLog.info("overlay-ui-app", "area.changed", {
        area: payload.area,
        section: payload.section,
      });
      setSessionAreaEvent(payload);
      if (shouldShowArea(payload, settings.showWhenNoHint)) {
        setLastArea(payload);
      }
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [settings.showWhenNoHint]);

  useEffect(() => {
    const unlisten = onCharacterChanged((payload) => {
      appLog.info("overlay-ui-app", "character.changed", {
        name: payload.name,
        level: payload.level,
      });
      setSessionCharacterEvent(payload);
      setCharacter(payload);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const unlisten = onCollectionTasksChanged(() => {
      syncAreaCompletions();
      setCollectionTasksRevision((revision) => revision + 1);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [syncAreaCompletions]);

  useEffect(() => {
    const unlisten = onProfileChanged((profiles) => {
      setProfilesState(profiles);
      syncAreaCompletions();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [syncAreaCompletions]);

  useEffect(() => {
    const unlisten = onLocaleChanged((payload) => {
      appLog.info("overlay-ui-app", "locale.changed", {
        locale: payload.locale,
        effectiveBuildFile: profileBuildContext.effectiveBuildFile,
      });
      // Force re-application even if effective build is unchanged so the
      // area-hints + build-info reload re-fetches via the new locale.
      lastAppliedBuildRef.current = null;
      void applyEffectiveBuild(profileBuildContext.effectiveBuildFile);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [applyEffectiveBuild, profileBuildContext.effectiveBuildFile]);

  useEffect(() => {
    const unlisten = onClientLogLine((line) => {
      setClientLines((lines) => [...lines.slice(-79), line]);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const switchProfile = useCallback(
    async (name: string) => {
      appLog.info("overlay-ui-app", "profile.switch", { name });
      await switchAppProfile(name);
      const [nextCharacter, nextProfiles] = await Promise.all([
        loadCharacter(),
        listProfiles(),
      ]);
      setCharacter(nextCharacter);
      setProfilesState(nextProfiles);
      syncAreaCompletions();
    },
    [syncAreaCompletions],
  );

  const setProfileBuildFile = useCallback(async (buildFile: string) => {
    lastAppliedBuildRef.current = null;
    await setActiveProfileBuildFile(buildFile);
    const nextProfiles = await listProfiles();
    setProfilesState(nextProfiles);
  }, []);

  const dismissBuildFileWarning = useCallback(() => {
    setBuildFileWarning(null);
  }, []);

  const dismissHotkeyConflict = useCallback(() => {
    setHotkeyConflictDismissed(true);
  }, []);

  const saveOverlayHotkeySettings = useCallback(
    async (
      patch: Partial<Pick<AppSettings, "overlayHotkeyEnabled" | "overlayHotkey">>,
    ): Promise<OverlayHotkeyStatus> => {
      const merged: AppSettings = {
        ...settings,
        ...patch,
        overlayHotkey: (patch.overlayHotkey ?? settings.overlayHotkey).trim(),
      };
      await saveAppSettings(merged);
      setSettings(merged);
      setHotkeyConflictDismissed(false);
      const status = await getOverlayHotkeyStatus();
      setOverlayHotkeyStatus(status);
      return status;
    },
    [settings],
  );

  const saveSettings = useCallback(async (next: AppSettings) => {
    setError(null);
    setWatcherStartError(null);
    const normalized = {
      ...next,
      opacity: clampOpacity(next.opacity),
      compactAreaHintDurationMs: clampCompactAreaHintDurationMs(
        next.compactAreaHintDurationMs,
      ),
    };
    try {
      await saveAppSettings(normalized);
      appLog.info("overlay-ui-settings", "settings.saved", {
        clientTxtPath: normalized.clientTxtPath,
        devMode: normalized.devMode,
      });
      setSettingsFileMissing(false);
      setBuildFiles(await listBuildFiles());
      setSettings(normalized);
      try {
        setOverlayHotkeyStatus(await getOverlayHotkeyStatus());
        setHotkeyConflictDismissed(false);
      } catch {
        // hotkey status refresh is best-effort after save
      }
      if (normalized.clientTxtPath) {
        try {
          const initialArea = await startWatcher(
            normalized.clientTxtPath,
            normalized.devMode,
          );
          setWatcherStartError(null);
          setWatcherStatus(RUNNING_WATCHER_STATUS);
          setLastClientLogAtMs(null);
          setSessionAreaEvent(initialArea);
          setSessionCharacterEvent(null);
          if (initialArea && shouldShowArea(initialArea, normalized.showWhenNoHint)) {
            setLastArea(initialArea);
          } else {
            setLastArea(null);
          }
        } catch (e) {
          setWatcherStartError(String(e));
          setSessionAreaEvent(null);
          setSessionCharacterEvent(null);
          setLastClientLogAtMs(null);
          setLastArea(null);
        }
      } else {
        await stopWatcher();
        setWatcherStatus({ state: "stopped", message: "stopped" });
        setWatcherStartError(null);
        setSessionAreaEvent(null);
        setSessionCharacterEvent(null);
        setLastClientLogAtMs(null);
        setLastArea(null);
      }
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }, []);

  const watcherStatusView = useMemo(
    () =>
      deriveWatcherStatusView({
        clientTxtPath: settings.clientTxtPath,
        watcherStartError,
        watcherStatus,
        sessionAreaEvent,
        sessionCharacterEvent,
        lastClientLogAtMs,
        nowMs: healthClockMs,
      }),
    [
      settings.clientTxtPath,
      watcherStartError,
      watcherStatus,
      sessionAreaEvent,
      sessionCharacterEvent,
      lastClientLogAtMs,
      healthClockMs,
    ],
  );

  const clientTxtHealth = useMemo(
    () => deriveClientTxtHealth(watcherStatusView),
    [watcherStatusView],
  );

  const applyLastArea = useCallback((area: AreaEvent) => {
    setLastArea(area);
    setSessionAreaEvent(area);
  }, []);

  return {
    settings,
    lastArea,
    applyLastArea,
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
    settingsFileMissing,
  };
}
