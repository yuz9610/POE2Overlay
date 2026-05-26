import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listBuildDrafts,
  listBuildFiles,
  loadBuildDraft,
  loadBuildInfo,
  onBuildFilesChanged,
} from "../src/api/tauri";
import type { BuildDraft, BuildInfo, BuildManagerKind } from "../src/types";
import { appLog } from "../src/shared/appLog";

/** Overlay 引導專用；與 `onboardingSampleData.ts` 的 `ONBOARDING_SAMPLE_BUILD_FILE` 一致。 */
const EXCLUDED_BUILD_FILES = new Set(["onboarding-sample.json"]);

const BUILD_FILES_CHANGED_DEBOUNCE_MS = 350;

export type BuildListItemStatus = "loading" | "ok" | "error";

export interface BuildListItem {
  fileName: string;
  kind: BuildManagerKind;
  status: BuildListItemStatus;
  info?: BuildInfo;
  draft?: BuildDraft;
  errorMessage?: string;
}

export interface BuildListState {
  items: BuildListItem[];
  listError: string | null;
  loading: boolean;
  isEmpty: boolean;
  reload: () => void;
}

function isListedBuildFile(fileName: string): boolean {
  return !EXCLUDED_BUILD_FILES.has(fileName);
}

async function loadPublishedItem(
  fileName: string,
  notFoundMessage: string,
): Promise<BuildListItem> {
  try {
    const info = await loadBuildInfo(fileName);
    if (!info) {
      return {
        fileName,
        kind: "published",
        status: "error",
        errorMessage: notFoundMessage,
      };
    }
    return {
      fileName,
      kind: "published",
      status: "ok",
      info,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      fileName,
      kind: "published",
      status: "error",
      errorMessage: message,
    };
  }
}

async function loadDraftItem(fileName: string): Promise<BuildListItem> {
  try {
    const draft = await loadBuildDraft(fileName);
    return {
      fileName,
      kind: "draft",
      status: "ok",
      draft,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      fileName,
      kind: "draft",
      status: "error",
      errorMessage: message,
    };
  }
}

export function useBuildList(): BuildListState {
  const { t } = useTranslation();
  const [items, setItems] = useState<BuildListItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;
    let unlisten: (() => void) | undefined;

    void onBuildFilesChanged(() => {
      if (cancelled) {
        return;
      }
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!cancelled) {
          setReloadToken((token) => token + 1);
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
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchList() {
      setLoading(true);
      setListError(null);

      try {
        const [publishedFiles, draftFiles] = await Promise.all([
          listBuildFiles(),
          listBuildDrafts(),
        ]);
        if (cancelled) {
          return;
        }

        const publishedNames = publishedFiles.filter(isListedBuildFile);
        const pendingItems: BuildListItem[] = [
          ...draftFiles.map((fileName) => ({
            fileName,
            kind: "draft" as const,
            status: "loading" as const,
          })),
          ...publishedNames.map((fileName) => ({
            fileName,
            kind: "published" as const,
            status: "loading" as const,
          })),
        ];
        setItems(pendingItems);

        const notFoundMessage = t("state.notFoundBuildContent");
        const [draftItems, publishedItems] = await Promise.all([
          Promise.all(draftFiles.map((fileName) => loadDraftItem(fileName))),
          Promise.all(
            publishedNames.map((fileName) =>
              loadPublishedItem(fileName, notFoundMessage),
            ),
          ),
        ]);

        if (!cancelled) {
          const loadedItems = [...draftItems, ...publishedItems];
          setItems(loadedItems);
          appLog.info("bd-ui-list", "loaded", {
            drafts: draftItems.length,
            published: publishedItems.length,
            errors: loadedItems.filter((item) => item.status === "error").length,
          });
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          appLog.warn("bd-ui-list", "load.failed", { error: message });
          setListError(message);
          setItems([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void fetchList();

    return () => {
      cancelled = true;
    };
  }, [reloadToken, t]);

  const isEmpty = !loading && !listError && items.length === 0;

  return { items, listError, loading, isEmpty, reload };
}

export interface BuildListSelection {
  fileName: string;
  kind: BuildManagerKind;
}
