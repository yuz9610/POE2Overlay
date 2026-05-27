import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  loadBuildInfo,
  onBuildFilesChanged,
  saveBuildInfo,
} from "../src/api/tauri";
import type { BuildInfo } from "../src/types";
import { SUPPORTED_BUILD_SCHEMA_VERSION } from "../src/types";
import type { GemIndex } from "../src/utils/gemIndex";
import {
  ensureSupportedBuild,
  prepareBuildForSaveWithCatalog,
} from "../src/utils/buildSchema";
import { appLog } from "../src/shared/appLog";

const SELF_SAVE_SUPPRESS_MS = 800;
const BUILD_FILES_CHANGED_DEBOUNCE_MS = 350;

export type BuildEditorPhase =
  | "idle"
  | "loading"
  | "ready"
  | "loadFailed"
  | "saving";

export interface BuildEditorState {
  phase: BuildEditorPhase;
  draft: BuildInfo | null;
  loadError: string | null;
  saveError: string | null;
  saveSuccess: boolean;
  diskUpdated: boolean;
  isDirty: boolean;
  setDraft: (updater: BuildInfo | ((previous: BuildInfo) => BuildInfo)) => void;
  save: () => Promise<boolean>;
  reloadFromDisk: () => Promise<void>;
  dismissDiskUpdated: () => void;
  clearSaveFeedback: () => void;
}

interface BuildEditorDeps {
  gemIndex: GemIndex | null;
}

function normalizeBuildInfo(info: BuildInfo): BuildInfo {
  // BD Manager handles Build JSON 1.0 only. Older schemas are rejected so the
  // editor never silently round-trips legacy fields. Existing v2 builds were
  // migrated offline in I030-09; user must migrate manually before editing.
  const ensured = ensureSupportedBuild(info);
  return {
    ...ensured,
    schemaVersion: SUPPORTED_BUILD_SCHEMA_VERSION,
    id: ensured.id ?? "",
    gameVersion: ensured.gameVersion ?? "",
    language: ensured.language ?? "zh-TW",
    tags: ensured.tags ?? [],
    overview: ensured.overview ?? "",
    stages: ensured.stages ?? [],
    extraHints: ensured.extraHints ?? [],
    character: ensured.character ?? { classes: [], ascendancies: [] },
    source: ensured.source ?? {
      site: "",
      author: "",
      url: "",
      updatedAt: "",
    },
  };
}

function serializeDraft(draft: BuildInfo | null): string {
  return draft ? JSON.stringify(draft) : "";
}

export function useBuildEditor(
  fileName: string | null,
  deps: BuildEditorDeps,
): BuildEditorState {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<BuildEditorPhase>("idle");
  const [draft, setDraftState] = useState<BuildInfo | null>(null);
  const [baseline, setBaseline] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [diskUpdated, setDiskUpdated] = useState(false);

  const baselineRef = useRef("");
  const isDirtyRef = useRef(false);
  const suppressDiskCheckUntilRef = useRef(0);
  const phaseRef = useRef<BuildEditorPhase>("idle");

  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const loadDetail = useCallback(async (targetFile: string) => {
    appLog.info("bd-ui-editor", "load.begin", { file: targetFile });
    setPhase("loading");
    setLoadError(null);
    setSaveError(null);
    setSaveSuccess(false);
    setDiskUpdated(false);

    try {
      const info = await loadBuildInfo(targetFile);
      if (!info) {
        setPhase("loadFailed");
        setDraftState(null);
        setBaseline("");
        setLoadError(t("state.notFoundBuildContent"));
        return;
      }
      const normalized = normalizeBuildInfo(info);
      const snapshot = serializeDraft(normalized);
      setDraftState(normalized);
      setBaseline(snapshot);
      setPhase("ready");
      appLog.info("bd-ui-editor", "load.ready", { file: targetFile });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      appLog.warn("bd-ui-editor", "load.failed", { file: targetFile, error: message });
      setPhase("loadFailed");
      setDraftState(null);
      setBaseline("");
      setLoadError(message);
    }
  }, [t]);

  useEffect(() => {
    if (!fileName) {
      setPhase("idle");
      setDraftState(null);
      setBaseline("");
      setLoadError(null);
      setSaveError(null);
      setSaveSuccess(false);
      setDiskUpdated(false);
      return;
    }

    let cancelled = false;

    void (async () => {
      await loadDetail(fileName);
      if (cancelled) {
        return;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fileName, loadDetail]);

  useEffect(() => {
    if (!fileName) {
      return;
    }

    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;
    let unlisten: (() => void) | undefined;

    const checkDiskUpdate = async () => {
      if (cancelled || Date.now() < suppressDiskCheckUntilRef.current) {
        return;
      }
      if (phaseRef.current !== "ready" && phaseRef.current !== "saving") {
        return;
      }

      try {
        const info = await loadBuildInfo(fileName);
        if (cancelled || !info) {
          return;
        }
        const normalized = normalizeBuildInfo(info);
        const diskSnapshot = serializeDraft(normalized);
        if (diskSnapshot === baselineRef.current) {
          return;
        }

        if (isDirtyRef.current) {
          appLog.info("bd-ui-editor", "disk.updated.conflict", { file: fileName });
          setDiskUpdated(true);
          return;
        }

        setDraftState(normalized);
        setBaseline(diskSnapshot);
        setDiskUpdated(false);
        setSaveSuccess(false);
        setSaveError(null);
      } catch {
        // Background disk check failure is non-fatal; user can reload manually.
      }
    };

    void onBuildFilesChanged(() => {
      if (cancelled) {
        return;
      }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void checkDiskUpdate();
      }, BUILD_FILES_CHANGED_DEBOUNCE_MS);
    }).then((dispose) => {
      if (cancelled) {
        void dispose();
        return;
      }
      unlisten = dispose;
    });

    return () => {
      cancelled = true;
      clearTimeout(debounceTimer);
      void unlisten?.();
    };
  }, [fileName]);

  const setDraft = useCallback(
    (updater: BuildInfo | ((previous: BuildInfo) => BuildInfo)) => {
      setDraftState((previous) => {
        if (!previous) {
          return previous;
        }
        const next =
          typeof updater === "function" ? updater(previous) : updater;
        setSaveSuccess(false);
        setSaveError(null);
        return next;
      });
    },
    [],
  );

  const isDirty = useMemo(
    () => phase === "ready" && serializeDraft(draft) !== baseline,
    [baseline, draft, phase],
  );

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const save = useCallback(async (): Promise<boolean> => {
    if (!fileName || !draft || phase !== "ready") {
      return false;
    }
    setPhase("saving");
    setSaveError(null);
    setSaveSuccess(false);
    setDiskUpdated(false);
    try {
      if (!deps.gemIndex) {
        throw new Error(t("skills.transitionRequiresCatalog"));
      }
      const payload = prepareBuildForSaveWithCatalog(draft, {
        gemIndex: deps.gemIndex,
      });
      appLog.info("bd-ui-editor", "save.begin", { file: fileName });
      await saveBuildInfo(fileName, payload);
      const normalized = normalizeBuildInfo(payload);
      const snapshot = serializeDraft(normalized);
      setDraftState(normalized);
      setBaseline(snapshot);
      setPhase("ready");
      setSaveSuccess(true);
      appLog.info("bd-ui-editor", "save.ready", { file: fileName });
      suppressDiskCheckUntilRef.current = Date.now() + SELF_SAVE_SUPPRESS_MS;
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setPhase("ready");
      setSaveError(message);
      appLog.warn("bd-ui-editor", "save.failed", { file: fileName, error: message });
      return false;
    }
  }, [deps.gemIndex, draft, fileName, phase, t]);

  const reloadFromDisk = useCallback(async () => {
    if (!fileName) {
      return;
    }
    setDiskUpdated(false);
    await loadDetail(fileName);
  }, [fileName, loadDetail]);

  const dismissDiskUpdated = useCallback(() => {
    setDiskUpdated(false);
  }, []);

  const clearSaveFeedback = useCallback(() => {
    setSaveSuccess(false);
    setSaveError(null);
  }, []);

  return {
    phase,
    draft,
    loadError,
    saveError,
    saveSuccess,
    diskUpdated,
    isDirty,
    setDraft,
    save,
    reloadFromDisk,
    dismissDiskUpdated,
    clearSaveFeedback,
  };
}
