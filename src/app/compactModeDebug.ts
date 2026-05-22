import { appendOverlayDevLog } from "./overlayDevLog";

export function debugCompactMode(
  devMode: boolean,
  message: string,
  data?: Record<string, unknown>,
) {
  if (!devMode) {
    return;
  }

  appendOverlayDevLog(message, data);

  if (data) {
    console.debug(`[poe2-overlay] ${message}`, data);
    return;
  }

  console.debug(`[poe2-overlay] ${message}`);
}
