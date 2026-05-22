import { getCurrentWindow } from "@tauri-apps/api/window";
import { getMonitorWorkArea } from "../../api/tauri";
import {
  OVERLAY_MAX_WORK_AREA_HEIGHT_RATIO,
  OVERLAY_MAX_WORK_AREA_WIDTH_RATIO,
} from "./constants";
import { physicalToLogical } from "./coordinates";
import type { LayoutEnvironment } from "./types";

export async function collectLayoutEnvironment(): Promise<LayoutEnvironment> {
  const appWindow = getCurrentWindow();
  const [workArea, scaleFactor, outerSize] = await Promise.all([
    getMonitorWorkArea(),
    appWindow.scaleFactor(),
    appWindow.outerSize(),
  ]);

  return {
    scaleFactor,
    workArea,
    outerWidthPhysical: outerSize.width,
    outerHeightPhysical: outerSize.height,
  };
}

export function currentLogicalSize(env: LayoutEnvironment) {
  return {
    width: physicalToLogical(env.outerWidthPhysical, env.scaleFactor),
    height: physicalToLogical(env.outerHeightPhysical, env.scaleFactor),
  };
}

export function overlayMaxLogicalSize(env: LayoutEnvironment) {
  const { scaleFactor, workArea } = env;
  return {
    width: Math.floor(
      (workArea.width * OVERLAY_MAX_WORK_AREA_WIDTH_RATIO) / scaleFactor,
    ),
    height: Math.floor(
      (workArea.height * OVERLAY_MAX_WORK_AREA_HEIGHT_RATIO) / scaleFactor,
    ),
  };
}
