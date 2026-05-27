import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  loadBuildDraft,
  onBuildFilesChanged,
  saveBuildDraft,
} from "../src/api/tauri";
import type { BuildDraft } from "../src/types";
import { normalizeBuildDraft } from "../src/shared/normalizeBuildDraft";
import {
  countDraftExtractStats,
  detectDraftQualityWarnings,
} from "../src/shared/draftTextSanitize";
import { appLog } from "../src/shared/appLog";

const SELF_SAVE_SUPPRESS_MS = 800;
const BUILD_FILES_CHANGED_DEBOUNCE_MS = 350;

export type BuildDraftEditorPhase =
  | "idle"
  | "loading"
  | "ready"
  | "loadFailed"
  | "saving";

export interface BuildDraftEditorState {
  phase: BuildDraftEditorPhase;
  draft: BuildDraft | null;
  loadError: string | null;
  saveError: string | null;
  saveSuccess: boolean;
  diskUpdated: boolean;
  isDirty: boolean;
  setDraft: (
    updater: BuildDraft | ((previous: BuildDraft) => BuildDraft),
  ) => void;
  save: () => Promise<boolean>;
  reloadFromDisk: () => Promise<void>;
  dismissDiskUpdated: () => void;
  clearSaveFeedback: () => void;
}

function serializeDraft(draft: BuildDraft | null): string {
  return draft ? JSON.stringify(draft) : "";
}

export function useBuildDraftEditor(
  fileName: string | null,
): BuildDraftEditorState {
  const [phase, setPhase] = useState<BuildDraftEditorPhase>("idle");
  const [draft, setDraftState] = useState<BuildDraft | null>(null);
  const [baseline, setBaseline] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [diskUpdated, setDiskUpdated] = useState(false);

  const baselineRef = useRef("");
  const isDirtyRef = useRef(false);
  const suppressDiskCheckUntilRef = useRef(0);
  const phaseRef = useRef<BuildDraftEditorPhase>("idle");

  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const isDirty = useMemo(
    () => serializeDraft(draft) !== baseline,
    [draft, baseline],
  );

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  const loadFromDisk = useCallback(async () => {
    if (!fileName) {
      return;
    }
    setPhase("loading");
    setLoadError(null);
    setSaveError(null);
    setSaveSuccess(false);
    setDiskUpdated(false);

    try {
      const loaded = normalizeBuildDraft(await loadBuildDraft(fileName));
      const serialized = serializeDraft(loaded);
      setDraftState(loaded);
      setBaseline(serialized);
      baselineRef.current = serialized;
      setPhase("ready");
      const extractStats = countDraftExtractStats(loaded);
      const qualityWarnings = detectDraftQualityWarnings(loaded);
      appLog.info("bd-ui-editor", "draft.load.ok", {
        file: fileName,
        promptVersion: loaded.draft.promptVersion,
        ...extractStats,
        qualityWarningCount: qualityWarnings.length,
      });
      for (const warning of qualityWarnings) {
        appLog.warn("bd-ui-editor", "draft.quality.warn", {
          file: fileName,
          path: warning.path,
          code: warning.code,
          message: warning.message,
        });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setDraftState(null);
      setBaseline("");
      setLoadError(message);
      setPhase("loadFailed");
      appLog.warn("bd-ui-editor", "draft.load.failed", {
        file: fileName,
        error: message,
      });
    }
  }, [fileName]);

  useEffect(() => {
    void loadFromDisk();
  }, [loadFromDisk]);

  useEffect(() => {
    if (!fileName) {
      return;
    }

    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;
    let unlisten: (() => void) | undefined;

    void onBuildFilesChanged(() => {
      if (cancelled) {
        return;
      }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (cancelled || Date.now() < suppressDiskCheckUntilRef.current) {
          return;
        }
        if (phaseRef.current === "saving") {
          return;
        }
        if (isDirtyRef.current) {
          setDiskUpdated(true);
        } else {
          void loadFromDisk();
        }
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
  }, [fileName, loadFromDisk]);

  const setDraft = useCallback(
    (updater: BuildDraft | ((previous: BuildDraft) => BuildDraft)) => {
      setDraftState((previous) => {
        if (!previous) {
          return previous;
        }
        const next =
          typeof updater === "function"
            ? (updater as (value: BuildDraft) => BuildDraft)(previous)
            : updater;
        return next;
      });
      setSaveSuccess(false);
    },
    [],
  );

  const save = useCallback(async (): Promise<boolean> => {
    if (!fileName || !draft) {
      return false;
    }
    setPhase("saving");
    setSaveError(null);
    setSaveSuccess(false);

    try {
      await saveBuildDraft(fileName, draft);
      const serialized = serializeDraft(draft);
      setBaseline(serialized);
      baselineRef.current = serialized;
      suppressDiskCheckUntilRef.current = Date.now() + SELF_SAVE_SUPPRESS_MS;
      setSaveSuccess(true);
      setPhase("ready");
      appLog.info("bd-ui-editor", "draft.save.ok", { file: fileName });
      return true;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setSaveError(message);
      setPhase("ready");
      appLog.warn("bd-ui-editor", "draft.save.failed", {
        file: fileName,
        error: message,
      });
      return false;
    }
  }, [draft, fileName]);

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
    reloadFromDisk: loadFromDisk,
    dismissDiskUpdated: () => setDiskUpdated(false),
    clearSaveFeedback: () => {
      setSaveError(null);
      setSaveSuccess(false);
    },
  };
}
