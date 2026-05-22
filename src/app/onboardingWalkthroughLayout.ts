import { getCurrentWindow } from "@tauri-apps/api/window";
import { PhysicalSize } from "@tauri-apps/api/dpi";
import { getMonitorWorkArea, readWindowFrame } from "../api/tauri";
import { measureWalkthroughStackNaturalHeight } from "../cards/panelLayout";
import { CALLOUT_LANE_WIDTH } from "./onboardingCalloutLayout";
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

const OVERLAY_PADDING_X = 24;
const OVERLAY_PADDING_Y = 24;
const APP_CHROME_PADDING_Y = 24;
const MIN_OVERLAY_WIDTH = 400;
const MIN_OVERLAY_HEIGHT = 360;
const MAX_OVERLAY_WIDTH = 520;
const WALKTHROUGH_BOOTSTRAP_HEIGHT = 960;

/** 引導啟動時先給 overlay 區塊寬度，避免在量測完成前旁注欄被擠出視窗。 */
export const WALKTHROUGH_INITIAL_OVERLAY_WIDTH = 440;

/** 引導末段浮球示範區寬度（不含右側旁注欄）。 */
export const WALKTHROUGH_COMPACT_PREVIEW_WIDTH = 280;
/** 浮球示範步（8／9）共用固定視窗高度，步間切換不 resize。 */
export const WALKTHROUGH_COMPACT_LAYOUT_HEIGHT = 300;

export function isWalkthroughCompactLayoutMode(
  mode: WalkthroughLayoutMode,
): boolean {
  return mode === "compact-ball" || mode === "compact-hint";
}

export function measureWalkthroughOverlaySize(): {
  width: number;
  height: number;
} {
  const toolbar = document.querySelector(".overflow-menu-bar");
  const alerts = document.querySelector(".walkthrough-alerts-region");
  const stack = document.querySelector(".app-shell__overlay-pane .stack");

  const stackHeight =
    stack instanceof HTMLElement ? measureWalkthroughStackNaturalHeight(stack) : 0;
  const stackWidth = stack instanceof HTMLElement ? stack.scrollWidth : 0;

  const width = Math.min(
    MAX_OVERLAY_WIDTH,
    Math.max(MIN_OVERLAY_WIDTH, stackWidth + OVERLAY_PADDING_X),
  );

  const chromeHeight =
    (toolbar?.getBoundingClientRect().height ?? 0) +
    (alerts?.getBoundingClientRect().height ?? 0) +
    APP_CHROME_PADDING_Y;

  const height = Math.max(MIN_OVERLAY_HEIGHT, chromeHeight + stackHeight + OVERLAY_PADDING_Y);

  return { width, height };
}

export function walkthroughWindowWidth(overlayWidth: number) {
  return overlayWidth + CALLOUT_LANE_WIDTH;
}

async function maxWalkthroughWindowHeight() {
  const workArea = await getMonitorWorkArea();
  return Math.max(MIN_OVERLAY_HEIGHT, workArea.height - 48);
}

/** 引導一出現就拉寬視窗，並暫用較高視窗以便量測自然高度。 */
export async function bootstrapWalkthroughWindowLayout() {
  const before = await readWindowFrame();
  logWalkthroughLayout("bootstrapWalkthroughWindowLayout begin", {
    before: frameToLogPayload(before),
    targetOverlayWidth: WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
    targetWindowWidth: walkthroughWindowWidth(WALKTHROUGH_INITIAL_OVERLAY_WIDTH),
  });
  const appWindow = getCurrentWindow();
  const maxHeight = await maxWalkthroughWindowHeight();
  await appWindow.setSize(
    new PhysicalSize({
      width: walkthroughWindowWidth(WALKTHROUGH_INITIAL_OVERLAY_WIDTH),
      height: Math.min(maxHeight, WALKTHROUGH_BOOTSTRAP_HEIGHT),
    }),
  );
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
  const appWindow = getCurrentWindow();
  const maxHeight = await maxWalkthroughWindowHeight();
  const height = Math.min(maxHeight, overlayHeight);

  await appWindow.setSize(
    new PhysicalSize({
      width: walkthroughWindowWidth(overlayWidth),
      height,
    }),
  );

  const after = await readWindowFrame();
  logWalkthroughLayout("applyWalkthroughWindowLayout", {
    overlayWidth,
    overlayHeight,
    before: frameToLogPayload(before),
    after: frameToLogPayload(after),
  });

  return {
    overlayWidth,
    overlayHeight: height,
  };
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
  // 裝備推薦非同步載入後詞條展開會改變高度
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 400);
  });
  applyNaturalPanelHeights();
  await awaitAnimationFrames(2);

  const measured = measureWalkthroughOverlaySize();
  setOverlayWidth(measured.width);
  await applyWalkthroughWindowLayout(measured.width, measured.height);
  await awaitAnimationFrames(1);
  applyNaturalPanelHeights();
  return measured;
}

export async function applyWalkthroughCompactPreviewLayout() {
  await awaitAnimationFrames(2);
  await applyWalkthroughWindowLayout(
    WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
    WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
  );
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
  const appWindow = getCurrentWindow();
  await appWindow.setSize(savedFrame.size);
  await appWindow.setPosition(savedFrame.position);
  const after = await readWindowFrame();
  logWalkthroughLayout("restoreWalkthroughWindowLayout", {
    target: frameToLogPayload(savedFrame),
    before: frameToLogPayload(before),
    after: frameToLogPayload(after),
  });
}
