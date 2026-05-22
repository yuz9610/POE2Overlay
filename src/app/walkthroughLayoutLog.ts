import { appendOverlayDevLog } from "./overlayDevLog";
import type { readWindowFrame } from "../api/tauri";

export type WalkthroughWindowFrame = Awaited<ReturnType<typeof readWindowFrame>>;

export function frameToLogPayload(frame: WalkthroughWindowFrame | null | undefined) {
  if (!frame) {
    return null;
  }
  return {
    x: frame.position.x,
    y: frame.position.y,
    w: frame.size.width,
    h: frame.size.height,
  };
}

export function logWalkthroughLayout(
  event: string,
  data?: Record<string, unknown>,
) {
  const suffix =
    data && Object.keys(data).length > 0
      ? ` ${JSON.stringify(data)}`
      : "";
  const line = `[wt-layout] ${event}${suffix}`;
  console.log(line);
  appendOverlayDevLog(line);
}
