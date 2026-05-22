import { applyOverlayWindowLayout } from "./apply";
import { measureOverlayContentSize } from "./measure";
import { logOverlayWindowLayout } from "./log";
import type { OverlayLayoutRequest, OverlayWindowMode } from "./types";

let scheduled = false;
let pendingRequest: OverlayLayoutRequest | null = null;
let pendingCallbacks: Array<() => void> = [];

export interface ScheduleOverlayLayoutOptions {
  mode: OverlayWindowMode;
  reason: string;
  smartWindowResize?: boolean;
  stackRoot?: HTMLElement | null;
  settingsOpen?: boolean;
  includeWalkthroughAlerts?: boolean;
  onApplied?: () => void;
}

export function scheduleOverlayLayout(options: ScheduleOverlayLayoutOptions): void {
  const request: OverlayLayoutRequest = {
    mode: options.mode,
    reason: options.reason,
    smartWindowResize: options.smartWindowResize,
  };

  if (
    options.mode === "overlay" ||
    options.mode === "overlay-settings" ||
    options.mode === "overlay-walkthrough"
  ) {
    request.contentLogicalSize = measureOverlayContentSize({
      stackRoot: options.stackRoot,
      settingsOpen: options.settingsOpen ?? options.mode === "overlay-settings",
      includeWalkthroughAlerts: options.includeWalkthroughAlerts,
    });
  }

  pendingRequest = request;
  if (options.onApplied) {
    pendingCallbacks.push(options.onApplied);
  }

  if (scheduled) {
    return;
  }
  scheduled = true;

  requestAnimationFrame(() => {
    scheduled = false;
    const toRun = pendingRequest;
    const callbacks = pendingCallbacks;
    pendingRequest = null;
    pendingCallbacks = [];

    if (!toRun) {
      return;
    }

    void (async () => {
      try {
        await applyOverlayWindowLayout(toRun);
        for (const callback of callbacks) {
          callback();
        }
      } catch (error) {
        logOverlayWindowLayout("schedule failed", {
          error: error instanceof Error ? error.message : String(error),
          request: toRun,
        });
      }
    })();
  });
}

export async function normalizeOverlayWindowAtStartup(): Promise<void> {
  await applyOverlayWindowLayout({
    mode: "overlay",
    reason: "startup-normalize",
    smartWindowResize: false,
  });
}
