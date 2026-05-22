import { useSyncExternalStore } from "react";

const MAX_OVERLAY_DEV_LOG_LINES = 300;

let overlayDevLogLines: string[] = [];
const listeners = new Set<() => void>();

function notifyOverlayDevLogListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function appendOverlayDevLog(
  message: string,
  data?: Record<string, unknown>,
) {
  const timestamp = new Date().toLocaleTimeString();
  let suffix = "";
  if (data && Object.keys(data).length > 0) {
    try {
      suffix = ` ${JSON.stringify(data)}`;
    } catch {
      suffix = " [data unavailable]";
    }
  }
  overlayDevLogLines = [
    ...overlayDevLogLines,
    `[${timestamp}] ${message}${suffix}`,
  ].slice(-MAX_OVERLAY_DEV_LOG_LINES);
  notifyOverlayDevLogListeners();
}

export function clearOverlayDevLog() {
  overlayDevLogLines = [];
  notifyOverlayDevLogListeners();
}

function subscribeOverlayDevLog(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getOverlayDevLogSnapshot() {
  return overlayDevLogLines;
}

export function useOverlayDevLogLines() {
  return useSyncExternalStore(
    subscribeOverlayDevLog,
    getOverlayDevLogSnapshot,
    getOverlayDevLogSnapshot,
  );
}
