import type { WalkthroughRect } from "./useWalkthroughTargetRect";

export const CALLOUT_LANE_WIDTH = 380;
export const CALLOUT_ESTIMATED_HEIGHT = 240;
const MARGIN = 16;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** 旁注在獨立欄內垂直對齊高亮區（欄位於 overlay 視窗右側外沿）。 */
export function resolveOnboardingCalloutStyle(
  rect: WalkthroughRect | null,
  viewportHeight = window.innerHeight,
): {
  marginTop: number;
  maxWidth: string;
} {
  if (!rect) {
    return {
      marginTop: Math.max(MARGIN, viewportHeight / 2 - CALLOUT_ESTIMATED_HEIGHT / 2),
      maxWidth: "100%",
    };
  }

  let marginTop = rect.top + rect.height / 2 - CALLOUT_ESTIMATED_HEIGHT / 2;
  marginTop = clamp(marginTop, MARGIN, viewportHeight - CALLOUT_ESTIMATED_HEIGHT - MARGIN);

  return {
    marginTop,
    maxWidth: "100%",
  };
}
