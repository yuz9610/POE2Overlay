import type { AreaEvent, AppSettings } from "../types";

export const DEFAULT_OVERLAY_HOTKEY = "F6";

export const DEFAULT_SETTINGS: AppSettings = {
  clientTxtPath: "",
  showWhenNoHint: true,
  opacity: 0.88,
  devMode: false,
  overlayHotkeyEnabled: true,
  overlayHotkey: DEFAULT_OVERLAY_HOTKEY,
  compactAreaHintEnabled: true,
  compactAreaHintDurationMs: 4000,
};

export function clampOpacity(value: number | undefined) {
  return Math.min(1, Math.max(0.2, value ?? DEFAULT_SETTINGS.opacity));
}

export function shouldShowArea(area: AreaEvent, showWhenNoHint: boolean) {
  return area.hasCustomHint || area.extraHint.trim().length > 0 || showWhenNoHint;
}

export function clampCompactAreaHintDurationMs(value: number | undefined) {
  return Math.min(
    10_000,
    Math.max(1_500, value ?? DEFAULT_SETTINGS.compactAreaHintDurationMs),
  );
}
