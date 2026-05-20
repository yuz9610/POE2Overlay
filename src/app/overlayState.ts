import type { AreaEvent, AppSettings } from "../types";

export const DEFAULT_SETTINGS: AppSettings = {
  clientTxtPath: "",
  buildFile: "",
  showWhenNoHint: true,
  opacity: 0.88,
  devMode: false,
};

export function clampOpacity(value: number | undefined) {
  return Math.min(1, Math.max(0.2, value ?? DEFAULT_SETTINGS.opacity));
}

export function shouldShowArea(area: AreaEvent, showWhenNoHint: boolean) {
  return area.hasCustomHint || area.extraHint.trim().length > 0 || showWhenNoHint;
}
