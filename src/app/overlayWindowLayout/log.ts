import { appLog } from "../../shared/appLog";

export function logOverlayWindowLayout(
  event: string,
  payload?: Record<string, unknown>,
) {
  appLog.debug("overlay-ui-layout", event, payload);
}
