import { measureWalkthroughStackNaturalHeight } from "../../cards/panelLayout";
import {
  OVERLAY_CHROME_EXTRA_Y,
  OVERLAY_CONTENT_PADDING_X,
  OVERLAY_CONTENT_PADDING_Y,
  OVERLAY_MIN_LOGICAL_HEIGHT,
  OVERLAY_MIN_LOGICAL_WIDTH,
} from "./constants";
import type { LogicalSize } from "./types";

export interface MeasureOverlayContentOptions {
  stackRoot?: HTMLElement | null;
  includeWalkthroughAlerts?: boolean;
  settingsOpen?: boolean;
}

function measureElementNaturalHeight(element: HTMLElement): number {
  const style = element.style;
  const previous = {
    height: style.height,
    maxHeight: style.maxHeight,
    overflow: style.overflow,
  };
  style.height = "auto";
  style.maxHeight = "none";
  style.overflow = "visible";
  const measured = Math.ceil(
    Math.max(element.getBoundingClientRect().height, element.scrollHeight),
  );
  style.height = previous.height;
  style.maxHeight = previous.maxHeight;
  style.overflow = previous.overflow;
  return measured;
}

export function measureOverlayContentSize(
  options: MeasureOverlayContentOptions = {},
): LogicalSize {
  const toolbar = document.querySelector(".overflow-menu-bar");

  if (options.settingsOpen) {
    const settingsPanel = document.querySelector(".settings-panel");
    if (settingsPanel instanceof HTMLElement) {
      const chromeHeight = toolbar?.getBoundingClientRect().height ?? 0;
      const settingsHeight = measureElementNaturalHeight(settingsPanel);
      const width = Math.max(
        OVERLAY_MIN_LOGICAL_WIDTH,
        settingsPanel.scrollWidth + OVERLAY_CONTENT_PADDING_X,
      );
      const height = Math.max(
        OVERLAY_MIN_LOGICAL_HEIGHT,
        chromeHeight + settingsHeight + OVERLAY_CONTENT_PADDING_Y,
      );
      return { width, height };
    }
  }

  const stack =
    options.stackRoot ??
    document.querySelector(".app-shell__overlay-pane .stack") ??
    document.querySelector(".app > .stack");

  const alerts = options.includeWalkthroughAlerts
    ? document.querySelector(".walkthrough-alerts-region")
    : null;

  const stackHeight =
    stack instanceof HTMLElement ? measureWalkthroughStackNaturalHeight(stack) : 0;
  const stackWidth = stack instanceof HTMLElement ? stack.scrollWidth : 0;

  const chromeHeight =
    (toolbar?.getBoundingClientRect().height ?? 0) +
    (alerts?.getBoundingClientRect().height ?? 0) +
    OVERLAY_CHROME_EXTRA_Y;

  return {
    width: Math.max(OVERLAY_MIN_LOGICAL_WIDTH, stackWidth + OVERLAY_CONTENT_PADDING_X),
    height: Math.max(
      OVERLAY_MIN_LOGICAL_HEIGHT,
      chromeHeight + stackHeight + OVERLAY_CONTENT_PADDING_Y,
    ),
  };
}

/** @deprecated Use measureOverlayContentSize — kept for walkthrough call sites during migration. */
export function measureWalkthroughOverlaySize(): LogicalSize {
  return measureOverlayContentSize({ includeWalkthroughAlerts: true });
}
