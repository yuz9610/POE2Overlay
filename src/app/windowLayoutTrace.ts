import { invoke } from "@tauri-apps/api/core";

/** Write to logs/overlay.log via Rust (target wt-layout). Works without devMode. */
export function traceWindowLayout(
  event: string,
  payload?: Record<string, unknown>,
) {
  void invoke("trace_window_layout", {
    event,
    payload: payload ?? null,
  }).catch(() => {
    // Vite-only dev without Tauri shell
  });
}

/** Rust-side snapshot: outer frame, work area, compact/ball classification. */
export async function traceWindowLayoutSnapshot(event: string) {
  try {
    await invoke("trace_window_layout_snapshot", { event });
  } catch {
    // ignore
  }
}
