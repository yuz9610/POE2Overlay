import { useCallback, useEffect, useMemo, useState } from "react";
import {
  listBuildFiles,
  listProfiles,
  loadBuildInfo,
  loadCharacter,
  loadFlaskReminders,
  loadGemReminders,
  loadSettings,
  onAreaChanged,
  onBuildChanged,
  onBuildFilesChanged,
  onCharacterChanged,
  onClientLogLine,
  onClientTxtActivity,
  onCollectionTasksChanged,
  onProfileChanged,
  onWatcherStatus,
  reloadAreaHints,
  saveSettings as saveAppSettings,
  startBuildWatcher,
  startWatcher,
  stopBuildWatcher,
  stopWatcher,
  switchProfile as switchAppProfile,
} from "../api/tauri";
import { DEFAULT_SETTINGS, clampOpacity, shouldShowArea } from "./overlayState";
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
  ProfilesState,
  WatcherStatus,
} from "../types";

export { clampOpacity } from "./overlayState";

const RUNNING_WATCHER_STATUS: WatcherStatus = {
  state: "running",
  message: "監聽中",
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
  const [collectionTasksRevision, setCollectionTasksRevision] = useState(0);
  const processStats = useDevProcessStats(settings.devMode);
  const syncAreaCompletions = useCollectionTaskSync(setLastArea);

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
        const [loadedSettings, loadedCharacter, loadedProfiles] =
          await Promise.all([loadSettings(), loadCharacter(), listProfiles()]);
        const [builds, loadedFlaskReminders, loadedGemReminders] =
          await Promise.all([
            listBuildFiles(),
            loadFlaskReminders(),
            loadGemReminders(),
          ]);
        const nextSettings = {
          ...DEFAULT_SETTINGS,
          ...loadedSettings,
          buildFile:
            loadedSettings.buildFile && builds.includes(loadedSettings.buildFile)
              ? loadedSettings.buildFile
              : "",
          opacity: clampOpacity(loadedSettings.opacity),
        };
        await reloadAreaHints(nextSettings.buildFile);
        setBuildFiles(builds);
        setFlaskReminderConfigs(loadedFlaskReminders);
        setGemReminderConfigs(loadedGemReminders);
        setSettings(nextSettings);
        setCharacter(loadedCharacter);
        setProfilesState(loadedProfiles);
        if (nextSettings.clientTxtPath) {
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
        console.error("[poe2-overlay] overlay bootstrap failed:", e);
        setError(String(e));
        setWatcherStatus({ state: "stopped", message: String(e) });
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!settings.buildFile) {
        setBuildInfo(null);
        return;
      }
      try {
        const loaded = await loadBuildInfo(settings.buildFile);
        if (!cancelled) {
          setBuildInfo(loaded);
        }
      } catch {
        if (!cancelled) {
          setBuildInfo(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [settings.buildFile]);

  useEffect(() => {
    void startBuildWatcher(settings.buildFile);
    return () => {
      void stopBuildWatcher();
    };
  }, [settings.buildFile]);

  useEffect(() => {
    const unlistenBuildChanged = onBuildChanged((payload) => {
      if (!payload.buildFile) {
        setBuildInfo(null);
        return;
      }
      void (async () => {
        try {
          const [loaded] = await Promise.all([
            loadBuildInfo(payload.buildFile),
            reloadAreaHints(payload.buildFile),
          ]);
          setBuildInfo(loaded);
        } catch {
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
  }, []);

  useEffect(() => {
    const unlisten = onAreaChanged((payload) => {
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
    const unlisten = onClientLogLine((line) => {
      setClientLines((lines) => [...lines.slice(-79), line]);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const switchProfile = useCallback(
    async (name: string) => {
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

  const saveSettings = useCallback(async (next: AppSettings) => {
    setError(null);
    setWatcherStartError(null);
    const normalized = { ...next, opacity: clampOpacity(next.opacity) };
    try {
      await saveAppSettings(normalized);
      await reloadAreaHints(normalized.buildFile);
      setBuildFiles(await listBuildFiles());
      setSettings(normalized);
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

  return {
    settings,
    lastArea,
    buildInfo,
    character,
    profilesState,
    clientLines,
    buildFiles,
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
    saveSettings,
  };
}
