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
  const step = ONBOARDING_WALKTHROUGH_STEPS[stepIndex];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= ONBOARDING_WALKTHROUGH_STEP_COUNT - 1;
  const calloutStyle = resolveOnboardingCalloutStyle(rect);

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
        <h3 id="onboarding-walkthrough-title">{step.title}</h3>
        <button
          type="button"
          className="ghost onboarding-walkthrough__exit"
          onClick={onExit}
        >
          退出引導
        </button>
      </div>
      <OnboardingWalkthroughCalloutBody target={step.target} body={step.body} />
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
            上一個
          </button>
        )}
        <span className="onboarding-walkthrough__progress">
          {stepIndex + 1}/{ONBOARDING_WALKTHROUGH_STEP_COUNT}
        </span>
        {isLast ? (
          <button
            type="button"
            className="onboarding-walkthrough__nav-slot"
            onClick={onFinish}
          >
            完成
          </button>
        ) : (
          <button
            type="button"
            className="onboarding-walkthrough__nav-slot"
            onClick={() => onStepChange(stepIndex + 1)}
          >
            下一個
          </button>
        )}
      </div>
    </div>
  );
}

/** 高亮層：僅覆蓋 overlay 內容區（不含右側旁注欄）。 */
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

/** 旁注欄：在 overlay 視窗右側獨立區域，不遮擋遊戲 overlay 內容。 */
export function OnboardingWalkthroughCallout(props: Props) {
  const rect = useWalkthroughTargetRect(
    ONBOARDING_WALKTHROUGH_STEPS[props.stepIndex].target,
    true,
    props.stepIndex,
    props.layoutRefreshKey,
  );

  return (
    <aside
      className="onboarding-callout-lane onboarding-callout-lane--highlighted"
      aria-label="引導說明"
    >
      <CalloutPanel {...props} rect={rect} />
    </aside>
  );
}

/** @deprecated 使用 Overlay + Callout 拆分；保留以免舊引用報錯。 */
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
