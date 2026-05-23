import { appLog } from "../shared/appLog";
import { appendOverlayDevLog } from "./overlayDevLog";

export function debugCompactMode(
  devMode: boolean,
  event: string,
  data?: Record<string, unknown>,
) {
  appLog.debug("overlay-ui-compact", event, data);
  if (!devMode) {
    return;
  }
  appendOverlayDevLog(event, data);
}
