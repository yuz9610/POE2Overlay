import { LogicalSize, PhysicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { FLOATING_BALL_SIZE } from "./floatingHintLayout";
import {
  OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
  OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
} from "./overlayWindowLayout/constants";
import { logicalToPhysical } from "./overlayWindowLayout/coordinates";
import { appLog } from "../shared/appLog";

const MIN_SIZE_INVOKE_TIMEOUT_MS = 300;

function isBallOuterSize(
  width: number,
  height: number,
  ballLogical: number,
  scaleFactor: number,
): boolean {
  const ballMax = logicalToPhysical(ballLogical + 8, scaleFactor);
  return width <= ballMax + 4 && height <= ballMax + 4;
}

function delay(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Best-effort only — Win borderless setMinSize can hang; never block layout on it. */
function trySetMinSizeBestEffort(
  size: LogicalSize | PhysicalSize | null,
  reason: string,
) {
  const appWindow = getCurrentWindow();
  void Promise.race([
    appWindow.setMinSize(size),
    delay(MIN_SIZE_INVOKE_TIMEOUT_MS).then(() => {
      throw new Error("setMinSize timeout");
    }),
  ]).catch((error: unknown) => {
    appLog.debug("overlay-ui-compact","compact-ball.set-min-size-skipped", {
      reason,
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

/** Shrink the native window to the floating ball (compact smart-resize must stay off). */
export async function applyCompactBallWindowSize(
  ballLogical = FLOATING_BALL_SIZE,
): Promise<PhysicalSize> {
  const appWindow = getCurrentWindow();
  const scaleFactor = await appWindow.scaleFactor();
  const ballLogicalSize = new LogicalSize(ballLogical, ballLogical);
  const ballPhysical = logicalToPhysical(ballLogical, scaleFactor);
  const ballPhysicalSize = new PhysicalSize(ballPhysical, ballPhysical);

  appLog.debug("overlay-ui-compact","compact-ball.apply-size.begin", {
    ballLogical,
    scaleFactor,
  });

  await appWindow.setSize(ballLogicalSize);
  await delay(16);
  let outerSize = await appWindow.outerSize();

  if (!isBallOuterSize(outerSize.width, outerSize.height, ballLogical, scaleFactor)) {
    await appWindow.setSize(ballPhysicalSize);
    await delay(16);
    outerSize = await appWindow.outerSize();
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (isBallOuterSize(outerSize.width, outerSize.height, ballLogical, scaleFactor)) {
      break;
    }
    await appWindow.setSize(ballLogicalSize);
    await delay(32);
    outerSize = await appWindow.outerSize();
  }

  trySetMinSizeBestEffort(ballLogicalSize, "after-shrink");

  appLog.debug("overlay-ui-compact","compact-ball.apply-size", {
    ballLogical,
    scaleFactor,
    outer: { w: outerSize.width, h: outerSize.height },
    isBall: isBallOuterSize(
      outerSize.width,
      outerSize.height,
      ballLogical,
      scaleFactor,
    ),
  });

  return outerSize;
}

export function restoreOverlayWindowSizeConstraints(): void {
  trySetMinSizeBestEffort(
    new LogicalSize(
      OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
      OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
    ),
    "restore-overlay",
  );
  void getCurrentWindow()
    .setMaxSize(null)
    .catch((error: unknown) => {
      appLog.debug("overlay-ui-compact","compact-ball.set-max-size-skipped", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
}

export { isBallOuterSize };
