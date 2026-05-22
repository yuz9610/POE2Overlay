import { readWindowFrame } from "../api/tauri";
import { CALLOUT_LANE_WIDTH } from "./onboardingCalloutLayout";
import {
  applyOverlayWindowLayout,
  applyPhysicalWindowFrame,
  collectLayoutEnvironment,
  measureOverlayContentSize,
} from "./overlayWindowLayout";
import { overlayMaxLogicalSize } from "./overlayWindowLayout/environment";
import {
  WALKTHROUGH_BOOTSTRAP_LOGICAL_HEIGHT,
  WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
  WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
  WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
} from "./overlayWindowLayout/constants";
import {
  frameToLogPayload,
  logWalkthroughLayout,
} from "./walkthroughLayoutLog";
import {
  WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX,
  WALKTHROUGH_FLOATING_BALL_STEP_INDEX,
} from "./onboardingWalkthroughSteps";

export type WalkthroughLayoutMode = "overlay" | "compact-ball" | "compact-hint";

export function getWalkthroughLayoutMode(stepIndex: number): WalkthroughLayoutMode {
  if (stepIndex === WALKTHROUGH_FLOATING_BALL_STEP_INDEX) {
    return "compact-ball";
  }
  if (stepIndex === WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX) {
    return "compact-hint";
  }
  return "overlay";
}

export {
  WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
  WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
  WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
} from "./overlayWindowLayout/constants";

export function isWalkthroughCompactLayoutMode(
  mode: WalkthroughLayoutMode,
): boolean {
  return mode === "compact-ball" || mode === "compact-hint";
}

export function walkthroughWindowWidth(overlayWidth: number) {
  return overlayWidth + CALLOUT_LANE_WIDTH;
}

/** @deprecated Use measureOverlayContentSize from overlayWindowLayout. */
export function measureWalkthroughOverlaySize() {
  return measureOverlayContentSize({ includeWalkthroughAlerts: true });
}

export async function bootstrapWalkthroughWindowLayout() {
  const before = await readWindowFrame();
  logWalkthroughLayout("bootstrapWalkthroughWindowLayout begin", {
    before: frameToLogPayload(before),
    targetOverlayWidth: WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
  });

  const env = await collectLayoutEnvironment();
  const maxHeight = overlayMaxLogicalSize(env).height;

  await applyOverlayWindowLayout({
    mode: "overlay-walkthrough",
    reason: "walkthrough-bootstrap",
    contentLogicalSize: {
      width: WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
      height: Math.min(maxHeight, WALKTHROUGH_BOOTSTRAP_LOGICAL_HEIGHT),
    },
  });

  const after = await readWindowFrame();
  logWalkthroughLayout("bootstrapWalkthroughWindowLayout end", {
    after: frameToLogPayload(after),
  });
}

export async function applyWalkthroughWindowLayout(
  overlayWidth: number,
  overlayHeight: number,
) {
  const before = await readWindowFrame();
  await applyOverlayWindowLayout({
    mode: "overlay-walkthrough",
    reason: "walkthrough-fit",
    contentLogicalSize: { width: overlayWidth, height: overlayHeight },
  });
  const after = await readWindowFrame();
  logWalkthroughLayout("applyWalkthroughWindowLayout", {
    overlayWidth,
    overlayHeight,
    before: frameToLogPayload(before),
    after: frameToLogPayload(after),
  });
  return { overlayWidth, overlayHeight };
}

function awaitAnimationFrames(count: number) {
  return new Promise<void>((resolve) => {
    const step = (remaining: number) => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });
}

export async function fitWalkthroughWindowAfterLayout(
  applyNaturalPanelHeights: () => void,
  setOverlayWidth: (width: number) => void,
) {
  await awaitAnimationFrames(2);
  applyNaturalPanelHeights();
  await awaitAnimationFrames(2);
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 400);
  });
  applyNaturalPanelHeights();
  await awaitAnimationFrames(2);

  const measured = measureOverlayContentSize({ includeWalkthroughAlerts: true });
  setOverlayWidth(measured.width);
  await applyWalkthroughWindowLayout(measured.width, measured.height);
  await awaitAnimationFrames(1);
  applyNaturalPanelHeights();
  return measured;
}

export async function applyWalkthroughCompactPreviewLayout() {
  await awaitAnimationFrames(2);
  await applyOverlayWindowLayout({
    mode: "walkthrough-compact-preview",
    reason: "walkthrough-compact-preview",
    contentLogicalSize: {
      width: WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
      height: WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
    },
  });
  return {
    width: WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
    height: WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
  };
}

export async function applyWalkthroughOverlayLayoutCached(
  width: number,
  height: number,
) {
  await applyWalkthroughWindowLayout(width, height);
  return { width, height };
}

export async function restoreWalkthroughWindowLayout(
  savedFrame: Awaited<ReturnType<typeof readWindowFrame>> | null,
) {
  if (!savedFrame) {
    logWalkthroughLayout("restoreWalkthroughWindowLayout skipped: null frame");
    return;
  }
  const before = await readWindowFrame();
  await applyPhysicalWindowFrame(savedFrame.size, savedFrame.position);
  const after = await readWindowFrame();
  logWalkthroughLayout("restoreWalkthroughWindowLayout", {
    target: frameToLogPayload(savedFrame),
    before: frameToLogPayload(before),
    after: frameToLogPayload(after),
  });
}
