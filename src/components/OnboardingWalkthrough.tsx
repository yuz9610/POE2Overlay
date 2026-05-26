import { useTranslation } from "react-i18next";
import { resolveOnboardingCalloutStyle } from "../app/onboardingCalloutLayout";
import {
  OnboardingWalkthroughCalloutBody,
} from "./OnboardingWalkthroughCalloutBody";
import { useWalkthroughTargetRect } from "../app/useWalkthroughTargetRect";
import {
  ONBOARDING_WALKTHROUGH_STEP_COUNT,
  ONBOARDING_WALKTHROUGH_STEPS,
} from "../app/onboardingWalkthroughSteps";
import type { WalkthroughRect } from "../app/useWalkthroughTargetRect";

interface Props {
  stepIndex: number;
  layoutRefreshKey: number;
  onStepChange: (nextIndex: number) => void;
  onExit: () => void;
  onFinish: () => void;
}

const SPOTLIGHT_PAD = 8;

function CalloutPanel({
  stepIndex,
  rect,
  onStepChange,
  onExit,
  onFinish,
}: {
  stepIndex: number;
  rect: WalkthroughRect | null;
  onStepChange: (nextIndex: number) => void;
  onExit: () => void;
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  const step = ONBOARDING_WALKTHROUGH_STEPS[stepIndex];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= ONBOARDING_WALKTHROUGH_STEP_COUNT - 1;
  const calloutStyle = resolveOnboardingCalloutStyle(rect);
  const body = step.bodyKey ? t(step.bodyKey) : "";

  return (
    <div
      className="onboarding-walkthrough__callout onboarding-walkthrough__callout--highlighted"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-walkthrough-title"
      style={{
        marginTop: calloutStyle.marginTop,
        maxWidth: calloutStyle.maxWidth,
      }}
    >
      <div className="onboarding-walkthrough__callout-header">
        <h3 id="onboarding-walkthrough-title">{t(step.titleKey)}</h3>
        <button
          type="button"
          className="ghost onboarding-walkthrough__exit"
          onClick={onExit}
        >
          {t("onboarding.exitGuide")}
        </button>
      </div>
      <OnboardingWalkthroughCalloutBody target={step.target} body={body} />
      <div className="onboarding-walkthrough__nav">
        {isFirst ? (
          <span
            className="onboarding-walkthrough__nav-slot"
            aria-hidden="true"
          />
        ) : (
          <button
            type="button"
            className="ghost onboarding-walkthrough__nav-slot"
            onClick={() => onStepChange(stepIndex - 1)}
          >
            {t("onboarding.previous")}
          </button>
        )}
        <span className="onboarding-walkthrough__progress">
          {t("onboarding.progress", {
            step: stepIndex + 1,
            total: ONBOARDING_WALKTHROUGH_STEP_COUNT,
          })}
        </span>
        {isLast ? (
          <button
            type="button"
            className="onboarding-walkthrough__nav-slot"
            onClick={onFinish}
          >
            {t("onboarding.finish")}
          </button>
        ) : (
          <button
            type="button"
            className="onboarding-walkthrough__nav-slot"
            onClick={() => onStepChange(stepIndex + 1)}
          >
            {t("onboarding.next")}
          </button>
        )}
      </div>
    </div>
  );
}

/** Highlight layer; covers only the overlay content area (right-side aside excluded). */
export function OnboardingWalkthroughOverlay({
  stepIndex,
  layoutRefreshKey,
}: {
  stepIndex: number;
  layoutRefreshKey: number;
}) {
  const step = ONBOARDING_WALKTHROUGH_STEPS[stepIndex];
  const rect = useWalkthroughTargetRect(
    step.target,
    true,
    stepIndex,
    layoutRefreshKey,
  );

  const spotlightStyle = rect
    ? {
        top: rect.top - SPOTLIGHT_PAD,
        left: rect.left - SPOTLIGHT_PAD,
        width: rect.width + SPOTLIGHT_PAD * 2,
        height: rect.height + SPOTLIGHT_PAD * 2,
      }
    : undefined;

  return (
    <div className="onboarding-walkthrough-overlay" role="presentation">
      {spotlightStyle ? (
        <div
          className="onboarding-walkthrough__spotlight"
          style={spotlightStyle}
          aria-hidden="true"
        />
      ) : (
        <div className="onboarding-walkthrough__shade" aria-hidden="true" />
      )}
    </div>
  );
}

/** Aside callout pane; rendered to the right of the overlay window. */
export function OnboardingWalkthroughCallout(props: Props) {
  const { t } = useTranslation();
  const rect = useWalkthroughTargetRect(
    ONBOARDING_WALKTHROUGH_STEPS[props.stepIndex].target,
    true,
    props.stepIndex,
    props.layoutRefreshKey,
  );

  return (
    <aside
      className="onboarding-callout-lane onboarding-callout-lane--highlighted"
      aria-label={t("onboarding.calloutAside")}
    >
      <CalloutPanel {...props} rect={rect} />
    </aside>
  );
}

/** @deprecated Use Overlay + Callout split. Kept to avoid breaking older callers. */
export function OnboardingWalkthrough(props: Props) {
  return (
    <>
      <OnboardingWalkthroughOverlay
        stepIndex={props.stepIndex}
        layoutRefreshKey={props.layoutRefreshKey}
      />
      <OnboardingWalkthroughCallout {...props} />
    </>
  );
}
