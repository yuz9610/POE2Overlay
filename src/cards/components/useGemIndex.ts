import { useEffect, useState } from "react";
import { logInvokeFailure } from "../../api/invokeTimeout";
import type { GemIndex } from "../../utils/gemIndex";
import { loadGemIndex } from "../../utils/gemIndex";

export type GemIndexLoadState =
  | { status: "loading" }
  | { status: "ready"; index: GemIndex }
  | { status: "error"; message: string };

export function useGemIndex(): GemIndexLoadState {
  const [state, setState] = useState<GemIndexLoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void loadGemIndex()
      .then((index) => {
        if (!cancelled) {
          setState({ status: "ready", index });
        }
      })
      .catch((error: unknown) => {
        logInvokeFailure("load_gem_data", error);
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : "Failed to load gem data";
          setState({ status: "error", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
