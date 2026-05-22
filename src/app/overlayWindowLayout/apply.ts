import { LogicalSize, PhysicalPosition, PhysicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { logOverlayWindowLayout } from "./log";
import { resolveWindowLayoutRequest } from "./resolve";
import type {
  LogicalSize as LogicalSizeShape,
  OverlayLayoutRequest,
  ResolvedWindowLayout,
} from "./types";

async function applyResolvedLayout(resolved: ResolvedWindowLayout): Promise<void> {
  const appWindow = getCurrentWindow();

  if (resolved.sizeKind === "logical") {
    const size = resolved.size as LogicalSizeShape;
    await appWindow.setSize(
      new LogicalSize(Math.round(size.width), Math.round(size.height)),
    );
    return;
  }

  const frame = resolved.size as {
    width: number;
    height: number;
    x?: number;
    y?: number;
  };
  await appWindow.setSize(new PhysicalSize(frame.width, frame.height));
  if (resolved.position) {
    await appWindow.setPosition(
      new PhysicalPosition(resolved.position.x, resolved.position.y),
    );
  }
}

export async function applyOverlayWindowLayout(
  request: OverlayLayoutRequest,
): Promise<ResolvedWindowLayout> {
  const resolved = await resolveWindowLayoutRequest(request);
  logOverlayWindowLayout(`apply ${request.mode}/${request.reason}`, resolved.debug);

  const forceApply =
    request.mode === "compact-hint" ||
    request.mode === "walkthrough-compact-preview" ||
    request.mode === "overlay-walkthrough" ||
    request.reason === "walkthrough-bootstrap";

  if (resolved.changed || forceApply) {
    await applyResolvedLayout(resolved);
  }

  return resolved;
}

export async function applyPhysicalWindowFrame(size: PhysicalSize, position?: PhysicalPosition) {
  const appWindow = getCurrentWindow();
  await appWindow.setSize(size);
  if (position) {
    await appWindow.setPosition(position);
  }
}
