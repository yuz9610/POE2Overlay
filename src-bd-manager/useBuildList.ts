import { useCallback, useEffect, useState } from "react";
import { listBuildFiles, loadBuildInfo } from "../src/api/tauri";
import type { BuildInfo } from "../src/types";

/** Overlay 引導專用；與 `onboardingSampleData.ts` 的 `ONBOARDING_SAMPLE_BUILD_FILE` 一致。 */
const EXCLUDED_BUILD_FILES = new Set(["onboarding-sample.json"]);

export type BuildListItemStatus = "loading" | "ok" | "error";

export interface BuildListItem {
  fileName: string;
  status: BuildListItemStatus;
  info?: BuildInfo;
  errorMessage?: string;
}

export interface BuildListState {
  items: BuildListItem[];
  listError: string | null;
  loading: boolean;
  reload: () => void;
}

function isListedBuildFile(fileName: string): boolean {
  return !EXCLUDED_BUILD_FILES.has(fileName);
}

async function loadBuildListItems(fileNames: string[]): Promise<BuildListItem[]> {
  return Promise.all(
    fileNames.map(async (fileName) => {
      try {
        const info = await loadBuildInfo(fileName);
        if (!info) {
          return {
            fileName,
            status: "error" as const,
            errorMessage: "找不到 build 內容",
          };
        }
        return {
          fileName,
          status: "ok" as const,
          info,
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          fileName,
          status: "error" as const,
          errorMessage: message,
        };
      }
    }),
  );
}

export function useBuildList(): BuildListState {
  const [items, setItems] = useState<BuildListItem[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchList() {
      setLoading(true);
      setListError(null);

      try {
        const files = (await listBuildFiles()).filter(isListedBuildFile);
        if (cancelled) {
          return;
        }

        if (files.length === 0) {
          setItems([]);
          return;
        }

        const pendingItems: BuildListItem[] = files.map((fileName) => ({
          fileName,
          status: "loading",
        }));
        setItems(pendingItems);

        const loadedItems = await loadBuildListItems(files);
        if (!cancelled) {
          setItems(loadedItems);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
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
  }, [reloadToken]);

  return { items, listError, loading, reload };
}
