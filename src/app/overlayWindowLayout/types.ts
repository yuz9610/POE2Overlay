import type { FloatingHintPlacement } from "../floatingHintLayout";
import type { ScreenRect, WorkAreaRect } from "../floatingHintLayout";

export type OverlayWindowMode =
  | "overlay"
  | "overlay-settings"
  | "overlay-walkthrough"
  | "walkthrough-compact-preview"
  | "compact-ball"
  | "compact-hint";

export interface LayoutEnvironment {
  scaleFactor: number;
  workArea: WorkAreaRect;
  outerWidthPhysical: number;
  outerHeightPhysical: number;
}

export interface LogicalSize {
  width: number;
  height: number;
}

export interface PhysicalFrame {
  width: number;
  height: number;
  x?: number;
  y?: number;
}

export interface OverlayLayoutRequest {
  mode: OverlayWindowMode;
  reason: string;
  /** Daily overlay: only when smart resize toggle is on. */
  smartWindowResize?: boolean;
  /** Pre-measured logical content size (overlay family modes). */
  contentLogicalSize?: LogicalSize;
  compactHint?: {
    toastLogicalWidth: number;
    toastLogicalHeight: number;
    placement: FloatingHintPlacement;
    ballSizeLogical: number;
    ballScreenRect: ScreenRect;
  };
  walkthroughCalloutLaneLogical?: number;
}

export interface ResolvedWindowLayout {
  size: LogicalSize | PhysicalFrame;
  sizeKind: "logical" | "physical";
  position?: { x: number; y: number };
  changed: boolean;
  debug: Record<string, unknown>;
}
