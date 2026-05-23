import { invoke } from "@tauri-apps/api/core";

export type AppLogLevel = "trace" | "debug" | "info" | "warn" | "error";

function emitAppLog(
  level: AppLogLevel,
  target: string,
  event: string,
  payload?: Record<string, unknown>,
) {
  void invoke("trace_app_log", {
    level,
    target,
    event,
    payload: payload ?? null,
  }).catch(() => {
    // Vite-only dev without Tauri shell
  });
}

export const appLog = {
  trace(target: string, event: string, payload?: Record<string, unknown>) {
    emitAppLog("trace", target, event, payload);
  },
  debug(target: string, event: string, payload?: Record<string, unknown>) {
    emitAppLog("debug", target, event, payload);
  },
  info(target: string, event: string, payload?: Record<string, unknown>) {
    emitAppLog("info", target, event, payload);
  },
  warn(target: string, event: string, payload?: Record<string, unknown>) {
    emitAppLog("warn", target, event, payload);
  },
  error(target: string, event: string, payload?: Record<string, unknown>) {
    emitAppLog("error", target, event, payload);
  },
};

/** Overlay window frame snapshot (Rust reads outer frame + work area). */
export async function traceOverlayWindowSnapshot(event: string) {
  try {
    await invoke("trace_window_layout_snapshot", { event });
  } catch {
    // ignore
  }
}
