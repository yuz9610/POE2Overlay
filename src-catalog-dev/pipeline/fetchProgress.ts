import type { CatalogFetchManifest, CatalogFetchRun, CatalogFetchStatus } from "../../types";

export interface FetchProgressBreakdown {
  total: number;
  completed: number;
  fetchFailures: number;
  parseFailures: number;
  failed: number;
  pending: number;
  completedPercent: number;
  failedPercent: number;
  pendingPercent: number;
}

type FetchProgressSource = {
  discoveredTotal?: number;
  completedCount?: number;
  fetchFailureCount?: number;
  parseFailureCount?: number;
  state?: string;
};

/** Reconcile legacy runs that only counted new HTTP writes in completedCount. */
export function fetchProgressBreakdown(source: FetchProgressSource): FetchProgressBreakdown {
  const total = source.discoveredTotal ?? 0;
  const fetchFailures = source.fetchFailureCount ?? 0;
  const parseFailures = source.parseFailureCount ?? 0;
  const failed = fetchFailures + parseFailures;
  let completed = source.completedCount ?? 0;
  let pending =
    source.pendingCount ?? Math.max(0, total - completed - failed);

  const terminalState = source.state === "completed" || source.state === "done";
  if (terminalState && failed === 0 && total > 0 && pending > 0) {
    completed = total;
    pending = 0;
  }

  const denom = total > 0 ? total : 1;
  return {
    total,
    completed,
    fetchFailures,
    parseFailures,
    failed,
    pending,
    completedPercent: Math.min(100, Math.round((completed / denom) * 100)),
    failedPercent: Math.min(100, Math.round((failed / denom) * 100)),
    pendingPercent: Math.min(100, Math.round((pending / denom) * 100)),
  };
}

export function fetchStatusProgress(status: CatalogFetchStatus): FetchProgressBreakdown {
  return fetchProgressBreakdown(status);
}

export function fetchManifestProgress(manifest: CatalogFetchManifest): FetchProgressBreakdown {
  return fetchProgressBreakdown(manifest);
}

export function fetchRunProgress(run: CatalogFetchRun): FetchProgressBreakdown {
  return fetchProgressBreakdown({
    ...run,
    state: run.lastState,
  });
}
