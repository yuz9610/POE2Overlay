import { computeExpandedHintFrame, FLOATING_BALL_SIZE } from "../floatingHintLayout";
import { CALLOUT_LANE_WIDTH } from "../onboardingCalloutLayout";
import { clamp, logicalToPhysical } from "./coordinates";
import {
  OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
  OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
  OVERLAY_MIN_LOGICAL_HEIGHT,
  OVERLAY_MIN_LOGICAL_WIDTH,
  WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
  WALKTHROUGH_COMPACT_PREVIEW_WIDTH,
  WALKTHROUGH_INITIAL_OVERLAY_WIDTH,
  WALKTHROUGH_BOOTSTRAP_LOGICAL_HEIGHT,
} from "./constants";
import { collectLayoutEnvironment, currentLogicalSize, overlayMaxLogicalSize } from "./environment";
import type {
  LayoutEnvironment,
  LogicalSize,
  OverlayLayoutRequest,
  ResolvedWindowLayout,
} from "./types";

function clampOverlayLogicalSize(
  env: LayoutEnvironment,
  size: LogicalSize,
  minWidth = OVERLAY_MIN_LOGICAL_WIDTH,
  minHeight = OVERLAY_MIN_LOGICAL_HEIGHT,
): LogicalSize {
  const max = overlayMaxLogicalSize(env);
  return {
    width: clamp(size.width, minWidth, max.width),
    height: clamp(size.height, minHeight, max.height),
  };
}

function overlayLogicalChanged(
  env: LayoutEnvironment,
  target: LogicalSize,
  epsilon = 2,
): boolean {
  const current = currentLogicalSize(env);
  return (
    target.width > current.width + epsilon || target.height > current.height + epsilon
  );
}

function resolveOverlayFamily(
  env: LayoutEnvironment,
  request: OverlayLayoutRequest,
): ResolvedWindowLayout {
  const measured =
    request.contentLogicalSize ??
    ({ width: OVERLAY_MIN_LOGICAL_WIDTH, height: OVERLAY_MIN_LOGICAL_HEIGHT } satisfies LogicalSize);

  let target = clampOverlayLogicalSize(env, measured);
  const current = currentLogicalSize(env);

  if (request.mode === "overlay-walkthrough") {
    const lane = request.walkthroughCalloutLaneLogical ?? CALLOUT_LANE_WIDTH;
    target = clampOverlayLogicalSize(env, target);
    const windowLogical: LogicalSize = {
      width: target.width + lane,
      height: target.height,
    };
    const max = overlayMaxLogicalSize(env);
    windowLogical.width = Math.min(
      windowLogical.width,
      max.width + lane,
    );
    windowLogical.height = clamp(
      windowLogical.height,
      OVERLAY_MIN_LOGICAL_HEIGHT,
      max.height,
    );
    const changed =
      windowLogical.width > current.width + 2 ||
      windowLogical.height > current.height + 2;
    return {
      size: windowLogical,
      sizeKind: "logical",
      changed,
      debug: { mode: request.mode, measured, target: windowLogical, current },
    };
  }

  if (request.mode === "walkthrough-compact-preview") {
    const preview: LogicalSize = {
      width: WALKTHROUGH_COMPACT_PREVIEW_WIDTH + CALLOUT_LANE_WIDTH,
      height: WALKTHROUGH_COMPACT_LAYOUT_HEIGHT,
    };
    return {
      size: preview,
      sizeKind: "logical",
      changed: true,
      debug: { mode: request.mode, preview },
    };
  }

  if (request.smartWindowResize) {
    target = {
      width: Math.max(current.width, target.width),
      height: Math.max(current.height, target.height),
    };
    target = clampOverlayLogicalSize(env, target);
    return {
      size: target,
      sizeKind: "logical",
      changed: overlayLogicalChanged(env, target),
      debug: { mode: request.mode, smart: true, measured, target, current },
    };
  }

  if (request.reason === "startup-normalize") {
    const absoluteMin: LogicalSize = {
      width: OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
      height: OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
    };
    target = {
      width: Math.max(current.width, absoluteMin.width),
      height: Math.max(current.height, absoluteMin.height),
    };
    target = clampOverlayLogicalSize(env, target, OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH, OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT);
    const changed =
      target.width > current.width + 2 || target.height > current.height + 2;
    return {
      size: target,
      sizeKind: "logical",
      changed,
      debug: { mode: request.mode, reason: request.reason, target, current },
    };
  }

  return {
    size: target,
    sizeKind: "logical",
    changed: false,
    debug: { mode: request.mode, skipped: "no-smart-resize", current },
  };
}

function resolveCompactBall(env: LayoutEnvironment): ResolvedWindowLayout {
  const ballLogical = FLOATING_BALL_SIZE;
  const target: LogicalSize = { width: ballLogical, height: ballLogical };
  const current = currentLogicalSize(env);
  const changed =
    Math.abs(current.width - ballLogical) > 2 ||
    Math.abs(current.height - ballLogical) > 2;
  return {
    size: target,
    sizeKind: "logical",
    changed,
    debug: { mode: "compact-ball", target, current },
  };
}

function resolveCompactHint(
  env: LayoutEnvironment,
  request: OverlayLayoutRequest,
): ResolvedWindowLayout {
  const hint = request.compactHint;
  if (!hint) {
    return {
      size: { width: FLOATING_BALL_SIZE, height: FLOATING_BALL_SIZE },
      sizeKind: "logical",
      changed: false,
      debug: { mode: "compact-hint", error: "missing compactHint" },
    };
  }

  const frame = computeExpandedHintFrame(
    hint.ballScreenRect,
    hint.toastLogicalWidth,
    hint.toastLogicalHeight,
    hint.placement,
    hint.ballSizeLogical,
  );

  return {
    size: {
      width: logicalToPhysical(frame.width, env.scaleFactor),
      height: logicalToPhysical(frame.height, env.scaleFactor),
      x: Math.round(frame.x),
      y: Math.round(frame.y),
    },
    sizeKind: "physical",
    position: { x: Math.round(frame.x), y: Math.round(frame.y) },
    changed: true,
    debug: { mode: "compact-hint", frameLogical: frame, scaleFactor: env.scaleFactor },
  };
}

export function resolveWindowLayout(
  env: LayoutEnvironment,
  request: OverlayLayoutRequest,
): ResolvedWindowLayout {
  switch (request.mode) {
    case "overlay":
    case "overlay-settings":
    case "overlay-walkthrough":
    case "walkthrough-compact-preview":
      return resolveOverlayFamily(env, request);
    case "compact-ball":
      return resolveCompactBall(env);
    case "compact-hint":
      return resolveCompactHint(env, request);
    default:
      return resolveOverlayFamily(env, request);
  }
}

export async function resolveWindowLayoutRequest(
  request: OverlayLayoutRequest,
): Promise<ResolvedWindowLayout> {
  const env = await collectLayoutEnvironment();
  return resolveWindowLayout(env, request);
}

export function walkthroughBootstrapLogicalSize(): LogicalSize {
  return {
    width: WALKTHROUGH_INITIAL_OVERLAY_WIDTH + CALLOUT_LANE_WIDTH,
    height: WALKTHROUGH_BOOTSTRAP_LOGICAL_HEIGHT,
  };
}

export { WALKTHROUGH_INITIAL_OVERLAY_WIDTH };
