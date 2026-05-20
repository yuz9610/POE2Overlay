import { useEffect, useState } from "react";

import { getProcessStats } from "../api/tauri";
import type { ProcessStats } from "../types";

export function useDevProcessStats(devMode: boolean) {
  const [processStats, setProcessStats] = useState<ProcessStats | null>(null);

  useEffect(() => {
    if (!devMode) {
      setProcessStats(null);
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const stats = await getProcessStats();
        if (!cancelled) {
          setProcessStats(stats);
        }
      } catch {
        if (!cancelled) {
          setProcessStats(null);
        }
      }
    };

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [devMode]);

  return processStats;
}
