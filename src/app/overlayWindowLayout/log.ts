export function logOverlayWindowLayout(message: string, payload?: Record<string, unknown>) {
  if (!import.meta.env.DEV) {
    return;
  }
  if (payload) {
    console.debug(`[wt-layout] ${message}`, payload);
  } else {
    console.debug(`[wt-layout] ${message}`);
  }
}
