import { useLayoutEffect, useState } from "react";
import type { OnboardingWalkthroughTarget } from "./onboardingWalkthroughSteps";

export interface WalkthroughRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function unionDomRects(rects: DOMRect[]): WalkthroughRect | null {
  if (rects.length === 0) {
    return null;
  }
  const top = Math.min(...rects.map((rect) => rect.top));
  const left = Math.min(...rects.map((rect) => rect.left));
  const right = Math.max(...rects.map((rect) => rect.right));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  return {
    top,
    left,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

function resolveTargetElements(target: OnboardingWalkthroughTarget): Element[] {
  switch (target) {
    case "app":
      return [
        ...document.querySelectorAll(".app--walkthrough-body"),
        ...document.querySelectorAll(".app--walkthrough-compact-preview"),
      ];
    case "build-equipment":
    case "build-skills":
    case "build-passives":
      return [
        ...document.querySelectorAll(`[data-walkthrough-target="${target}"]`),
      ];
    case "floating-ball":
      return [
        ...document.querySelectorAll(
          '[data-walkthrough-target="floating-ball"]',
        ),
      ];
    case "floating-ball-hint":
      return [
        ...document.querySelectorAll(
          '[data-walkthrough-target="floating-ball-hint"]',
        ),
      ];
    default:
      return [
        ...document.querySelectorAll(`[data-walkthrough-target="${target}"]`),
      ];
  }
}

function measureTarget(target: OnboardingWalkthroughTarget): WalkthroughRect | null {
  const elements = [...resolveTargetElements(target)];
  if (elements.length === 0) {
    return null;
  }
  const rects = elements
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0);
  return unionDomRects(rects);
}

export function useWalkthroughTargetRect(
  target: OnboardingWalkthroughTarget,
  active: boolean,
  stepIndex: number,
  layoutEpoch = 0,
) {
  const [rect, setRect] = useState<WalkthroughRect | null>(null);

  useLayoutEffect(() => {
    if (!active) {
      setRect(null);
      return;
    }

    const update = () => {
      setRect(measureTarget(target));
    };

    update();
    const frame = window.requestAnimationFrame(update);
    window.addEventListener("resize", update);
    const observeRoot =
      document.querySelector(".stack") ??
      document.querySelector(".onboarding-compact-preview");
    const observer = observeRoot
      ? new ResizeObserver(() => {
          update();
        })
      : null;
    if (observeRoot && observer) {
      observer.observe(observeRoot);
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [active, target, stepIndex, layoutEpoch]);

  return rect;
}
