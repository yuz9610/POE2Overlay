import { PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";
import {
  loadSettings,
  readWindowFrame,
  type WindowFrameState,
} from "../api/tauri";
import type { WindowState } from "../types";
import { restoreWalkthroughWindowLayout } from "./onboardingWalkthroughLayout";
import {
  frameToLogPayload,
  logWalkthroughLayout,
} from "./walkthroughLayoutLog";

export interface WalkthroughPreSessionSnapshot {
  frame: WindowFrameState;
  wasCompact: boolean;
}

const WALKTHROUGH_RESTORE_SETTLE_MS = 450;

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

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export function walkthroughFramesEqual(
  a: WindowFrameState,
  b: WindowFrameState,
): boolean {
  return (
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.size.width === b.size.width &&
    a.size.height === b.size.height
  );
}

/** 在 walkthroughSessionActive 變 true 之前呼叫，避免 layout effect 污染 snapshot。 */
export async function captureWalkthroughPreSessionSnapshot(
  wasCompact: boolean,
): Promise<WalkthroughPreSessionSnapshot> {
  const frame = await readWindowFrame();
  logWalkthroughLayout("capturePreSessionSnapshot", {
    frame: frameToLogPayload(frame),
    wasCompact,
  });
  try {
    const settings = await loadSettings();
    if (settings.windowState) {
      logWalkthroughLayout("capturePreSessionSnapshot settings backup", {
        windowState: settings.windowState,
      });
    }
  } catch (error) {
    logWalkthroughLayout("capturePreSessionSnapshot settings read failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return { frame, wasCompact };
}

export async function stabilizeWalkthroughRestoreFrame(
  target: WindowFrameState,
  label: string,
) {
  await awaitAnimationFrames(2);
  await delay(WALKTHROUGH_RESTORE_SETTLE_MS);
  const actual = await readWindowFrame();
  if (!walkthroughFramesEqual(actual, target)) {
    logWalkthroughLayout(`${label} re-apply after drift`, {
      target: frameToLogPayload(target),
      actual: frameToLogPayload(actual),
    });
    await restoreWalkthroughWindowLayout(target);
    return;
  }
  logWalkthroughLayout(`${label} stable`, {
    frame: frameToLogPayload(actual),
  });
}

export function windowStateToFrame(state: WindowState): WindowFrameState {
  return {
    position: new PhysicalPosition(state.x, state.y),
    size: new PhysicalSize(state.width, state.height),
  };
}
