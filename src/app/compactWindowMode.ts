/** Mirrors Rust COMPACT_WINDOW_MODE synchronously on the frontend. */
let compactModeActive = false;

export function setCompactModeActive(active: boolean) {
  compactModeActive = active;
}

export function isCompactModeActive() {
  return compactModeActive;
}
