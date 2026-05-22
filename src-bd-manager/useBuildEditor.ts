import { useCallback, useEffect, useMemo, useState } from "react";
import { loadBuildInfo, saveBuildInfo } from "../src/api/tauri";
import type { BuildInfo } from "../src/types";
import { migrateBuildInfo, prepareBuildForSave } from "../src/utils/buildSchema";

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
  isDirty: boolean;
  setDraft: (updater: BuildInfo | ((previous: BuildInfo) => BuildInfo)) => void;
  save: () => Promise<boolean>;
  clearSaveFeedback: () => void;
}

function normalizeBuildInfo(info: BuildInfo): BuildInfo {
  const migrated = migrateBuildInfo(info);
  return {
    ...migrated,
    id: migrated.id ?? "",
    gameVersion: migrated.gameVersion ?? "",
    language: migrated.language ?? "zh-TW",
    tags: migrated.tags ?? [],
    overview: migrated.overview ?? "",
    stages: migrated.stages ?? [],
    extraHints: migrated.extraHints ?? [],
    character: migrated.character ?? { classes: [], ascendancies: [] },
    source: migrated.source ?? {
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

export function useBuildEditor(fileName: string | null): BuildEditorState {
  const [phase, setPhase] = useState<BuildEditorPhase>("idle");
  const [draft, setDraftState] = useState<BuildInfo | null>(null);
  const [baseline, setBaseline] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!fileName) {
      setPhase("idle");
      setDraftState(null);
      setBaseline("");
      setLoadError(null);
      setSaveError(null);
      setSaveSuccess(false);
      return;
    }

    let cancelled = false;

    async function loadDetail() {
      const targetFile = fileName;
      if (!targetFile) {
        return;
      }
      setPhase("loading");
      setLoadError(null);
      setSaveError(null);
      setSaveSuccess(false);

      try {
        const info = await loadBuildInfo(targetFile);
        if (cancelled) {
          return;
        }
        if (!info) {
          setPhase("loadFailed");
          setDraftState(null);
          setBaseline("");
          setLoadError("找不到 build 內容");
          return;
        }
        const normalized = normalizeBuildInfo(info);
        const snapshot = serializeDraft(normalized);
        setDraftState(normalized);
        setBaseline(snapshot);
        setPhase("ready");
      } catch (error: unknown) {
        if (cancelled) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        setPhase("loadFailed");
        setDraftState(null);
        setBaseline("");
        setLoadError(message);
      }
    }

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [fileName]);

  const setDraft = useCallback(
    (updater: BuildInfo | ((previous: BuildInfo) => BuildInfo)) => {
      setDraftState((previous) => {
        if (!previous) {
          return previous;
        }
        const next =
          typeof updater === "function"
            ? updater(previous)
            : updater;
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

  const save = useCallback(async (): Promise<boolean> => {
    if (!fileName || !draft || phase !== "ready") {
      return false;
    }
    setPhase("saving");
    setSaveError(null);
    setSaveSuccess(false);
    try {
      const payload = prepareBuildForSave(draft);
      await saveBuildInfo(fileName, payload);
      const normalized = normalizeBuildInfo(payload);
      const snapshot = serializeDraft(normalized);
      setDraftState(normalized);
      setBaseline(snapshot);
      setPhase("ready");
      setSaveSuccess(true);
      return true;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      setPhase("ready");
      setSaveError(message);
      return false;
    }
  }, [draft, fileName, phase]);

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
    isDirty,
    setDraft,
    save,
    clearSaveFeedback,
  };
}
