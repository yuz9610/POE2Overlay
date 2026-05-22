export type FloatingHintPlacement =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left";

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface WorkAreaRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FloatingHintSizeLimits {
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
}

export const FLOATING_BALL_SIZE = 52;
export const FLOATING_TOAST_BALL_GAP = 8;
export const FLOATING_HINT_MIN_WIDTH = 160;
export const FLOATING_HINT_MAX_WIDTH = 360;
export const FLOATING_HINT_MIN_HEIGHT = 40;
export const FLOATING_HINT_MAX_HEIGHT = 220;
export const DEFAULT_FLOATING_HINT_PLACEMENT: FloatingHintPlacement =
  "bottom-right";

const PLACEMENT_CORNERS: FloatingHintPlacement[] = [
  "bottom-right",
  "bottom-left",
  "top-right",
  "top-left",
];

export function clampFloatingHintSize(
  width: number,
  height: number,
  limits: FloatingHintSizeLimits,
) {
  return {
    width: Math.min(
      limits.maxWidth,
      Math.max(limits.minWidth, Math.ceil(width)),
    ),
    height: Math.min(
      limits.maxHeight,
      Math.max(limits.minHeight, Math.ceil(height)),
    ),
  };
}

export function resolveFloatingHintSizeLimits(
  workArea: WorkAreaRect,
): FloatingHintSizeLimits {
  return {
    minWidth: FLOATING_HINT_MIN_WIDTH,
    maxWidth: Math.min(
      FLOATING_HINT_MAX_WIDTH,
      Math.max(FLOATING_HINT_MIN_WIDTH, Math.floor(workArea.width * 0.4)),
    ),
    minHeight: FLOATING_HINT_MIN_HEIGHT,
    maxHeight: Math.min(
      FLOATING_HINT_MAX_HEIGHT,
      Math.max(FLOATING_HINT_MIN_HEIGHT, Math.floor(workArea.height * 0.35)),
    ),
  };
}

export function getBallScreenRect(
  windowX: number,
  windowY: number,
  windowWidth: number,
  windowHeight: number,
  ballSize: number,
  placement: FloatingHintPlacement | "compact" = "compact",
): ScreenRect {
  if (placement === "compact" || placement === "bottom-right") {
    const right = windowX + windowWidth;
    const bottom = windowY + windowHeight;
    return {
      right,
      bottom,
      left: right - ballSize,
      top: bottom - ballSize,
    };
  }

  if (placement === "bottom-left") {
    const left = windowX;
    const bottom = windowY + windowHeight;
    return {
      left,
      bottom,
      right: left + ballSize,
      top: bottom - ballSize,
    };
  }

  if (placement === "top-right") {
    const right = windowX + windowWidth;
    const top = windowY;
    return {
      right,
      top,
      left: right - ballSize,
      bottom: top + ballSize,
    };
  }

  const left = windowX;
  const top = windowY;
  return {
    left,
    top,
    right: left + ballSize,
    bottom: top + ballSize,
  };
}

function cornerDistance(
  ballCenterX: number,
  ballCenterY: number,
  cornerX: number,
  cornerY: number,
) {
  const dx = ballCenterX - cornerX;
  const dy = ballCenterY - cornerY;
  return dx * dx + dy * dy;
}

function workAreaCorner(
  placement: FloatingHintPlacement,
  workArea: WorkAreaRect,
) {
  switch (placement) {
    case "bottom-right":
      return {
        x: workArea.x + workArea.width,
        y: workArea.y + workArea.height,
      };
    case "bottom-left":
      return { x: workArea.x, y: workArea.y + workArea.height };
    case "top-right":
      return { x: workArea.x + workArea.width, y: workArea.y };
    case "top-left":
      return { x: workArea.x, y: workArea.y };
  }
}

function frameFitsWorkArea(
  frame: { x: number; y: number; width: number; height: number },
  workArea: WorkAreaRect,
) {
  return (
    frame.x >= workArea.x &&
    frame.y >= workArea.y &&
    frame.x + frame.width <= workArea.x + workArea.width &&
    frame.y + frame.height <= workArea.y + workArea.height
  );
}

function rankPlacementsByInwardCorner(
  ballRect: ScreenRect,
  workArea: WorkAreaRect,
): FloatingHintPlacement[] {
  const ballCenterX = (ballRect.left + ballRect.right) / 2;
  const ballCenterY = (ballRect.top + ballRect.bottom) / 2;

  return PLACEMENT_CORNERS.map((placement) => {
    const corner = workAreaCorner(placement, workArea);
    return {
      placement,
      distance: cornerDistance(
        ballCenterX,
        ballCenterY,
        corner.x,
        corner.y,
      ),
    };
  })
    .sort((a, b) => {
      if (a.distance !== b.distance) {
        return a.distance - b.distance;
      }
      if (a.placement === DEFAULT_FLOATING_HINT_PLACEMENT) {
        return -1;
      }
      if (b.placement === DEFAULT_FLOATING_HINT_PLACEMENT) {
        return 1;
      }
      return 0;
    })
    .map(({ placement }) => placement);
}

export function resolveFloatingHintPlacement(
  ballRect: ScreenRect,
  toastWidth: number,
  toastHeight: number,
  workArea: WorkAreaRect,
): FloatingHintPlacement {
  for (const placement of rankPlacementsByInwardCorner(ballRect, workArea)) {
    const frame = computeExpandedHintFrame(
      ballRect,
      toastWidth,
      toastHeight,
      placement,
    );
    if (frameFitsWorkArea(frame, workArea)) {
      return placement;
    }
  }

  return DEFAULT_FLOATING_HINT_PLACEMENT;
}

/** Align overlay corner with floating ball; expand toward screen interior. */
export function computeOverlayRestoreFrame(
  ballRect: ScreenRect,
  overlayWidth: number,
  overlayHeight: number,
  placement: FloatingHintPlacement,
) {
  switch (placement) {
    case "top-left":
      return {
        x: ballRect.left,
        y: ballRect.top,
        width: overlayWidth,
        height: overlayHeight,
      };
    case "top-right":
      return {
        x: ballRect.right - overlayWidth,
        y: ballRect.top,
        width: overlayWidth,
        height: overlayHeight,
      };
    case "bottom-left":
      return {
        x: ballRect.left,
        y: ballRect.bottom - overlayHeight,
        width: overlayWidth,
        height: overlayHeight,
      };
    case "bottom-right":
      return {
        x: ballRect.right - overlayWidth,
        y: ballRect.bottom - overlayHeight,
        width: overlayWidth,
        height: overlayHeight,
      };
  }
}

export function clampFrameToWorkArea(
  frame: { x: number; y: number; width: number; height: number },
  workArea: WorkAreaRect,
) {
  let { x, y, width, height } = frame;

  if (width <= workArea.width) {
    const maxX = workArea.x + workArea.width - width;
    x = Math.min(Math.max(x, workArea.x), maxX);
  } else {
    x = workArea.x;
  }

  if (height <= workArea.height) {
    const maxY = workArea.y + workArea.height - height;
    y = Math.min(Math.max(y, workArea.y), maxY);
  } else {
    y = workArea.y;
  }

  return { x, y, width, height };
}

export function resolveOverlayRestorePlacement(
  ballRect: ScreenRect,
  overlayWidth: number,
  overlayHeight: number,
  workArea: WorkAreaRect,
): FloatingHintPlacement {
  for (const placement of rankPlacementsByInwardCorner(ballRect, workArea)) {
    const frame = computeOverlayRestoreFrame(
      ballRect,
      overlayWidth,
      overlayHeight,
      placement,
    );
    if (frameFitsWorkArea(frame, workArea)) {
      return placement;
    }
  }

  return DEFAULT_FLOATING_HINT_PLACEMENT;
}

export function resolveOverlayRestoreFrame(
  ballRect: ScreenRect,
  overlayWidth: number,
  overlayHeight: number,
  workArea: WorkAreaRect,
) {
  const placement = resolveOverlayRestorePlacement(
    ballRect,
    overlayWidth,
    overlayHeight,
    workArea,
  );
  const frame = computeOverlayRestoreFrame(
    ballRect,
    overlayWidth,
    overlayHeight,
    placement,
  );
  return clampFrameToWorkArea(frame, workArea);
}

export function computeExpandedHintFrame(
  ballRect: ScreenRect,
  toastWidth: number,
  toastHeight: number,
  placement: FloatingHintPlacement,
  ballSize: number = FLOATING_BALL_SIZE,
  gap: number = FLOATING_TOAST_BALL_GAP,
) {
  switch (placement) {
    case "bottom-right": {
      const width = Math.max(ballSize, toastWidth);
      const height = ballSize + gap + toastHeight;
      return {
        width,
        height,
        x: ballRect.right - width,
        y: ballRect.bottom - height,
      };
    }
    case "bottom-left": {
      const width = ballSize + gap + toastWidth;
      const height = ballSize + gap + toastHeight;
      return {
        width,
        height,
        x: ballRect.left,
        y: ballRect.bottom - height,
      };
    }
    case "top-right": {
      const width = Math.max(ballSize, toastWidth);
      const height = ballSize + gap + toastHeight;
      return {
        width,
        height,
        x: ballRect.right - width,
        y: ballRect.top,
      };
    }
    case "top-left": {
      const width = ballSize + gap + toastWidth;
      const height = ballSize + gap + toastHeight;
      return {
        width,
        height,
        x: ballRect.left,
        y: ballRect.top,
      };
    }
  }
}

export function computeCompactBallFrame(
  ballRect: ScreenRect,
  ballSize: number = FLOATING_BALL_SIZE,
) {
  return {
    width: ballSize,
    height: ballSize,
    x: ballRect.right - ballSize,
    y: ballRect.bottom - ballSize,
  };
}
