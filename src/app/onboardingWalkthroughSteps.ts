export type OnboardingWalkthroughTarget =
  | "app"
  | "toolbar"
  | "reminders-alerts"
  | "build-equipment"
  | "build-skills"
  | "build-passives"
  | "collection"
  | "settings-btn"
  | "floating-ball-minimize"
  | "floating-ball"
  | "floating-ball-hint";

export interface OnboardingWalkthroughStep {
  target: OnboardingWalkthroughTarget;
  /** i18n key resolving under namespace `overlay` (defaultNS). */
  titleKey: string;
  /** i18n key resolving under namespace `overlay`; may be empty for legend
   *  steps that render structured content via {@link OnboardingWalkthroughCalloutBody}. */
  bodyKey: string | null;
}

export const ONBOARDING_WALKTHROUGH_STEPS: OnboardingWalkthroughStep[] = [
  {
    target: "app",
    titleKey: "onboarding.steps.app.title",
    bodyKey: "onboarding.steps.app.body",
  },
  {
    target: "toolbar",
    titleKey: "onboarding.steps.toolbar.title",
    bodyKey: "onboarding.steps.toolbar.body",
  },
  {
    target: "reminders-alerts",
    titleKey: "onboarding.steps.reminders.title",
    bodyKey: "onboarding.steps.reminders.body",
  },
  {
    target: "build-equipment",
    titleKey: "onboarding.steps.buildEquipment.title",
    bodyKey: null,
  },
  {
    target: "build-skills",
    titleKey: "onboarding.steps.buildSkills.title",
    bodyKey: null,
  },
  {
    target: "build-passives",
    titleKey: "onboarding.steps.buildPassives.title",
    bodyKey: null,
  },
  {
    target: "collection",
    titleKey: "onboarding.steps.collection.title",
    bodyKey: "onboarding.steps.collection.body",
  },
  {
    target: "settings-btn",
    titleKey: "onboarding.steps.settingsBtn.title",
    bodyKey: "onboarding.steps.settingsBtn.body",
  },
  {
    target: "floating-ball-minimize",
    titleKey: "onboarding.steps.floatingBallMinimize.title",
    bodyKey: "onboarding.steps.floatingBallMinimize.body",
  },
  {
    target: "floating-ball",
    titleKey: "onboarding.steps.floatingBall.title",
    bodyKey: "onboarding.steps.floatingBall.body",
  },
  {
    target: "floating-ball-hint",
    titleKey: "onboarding.steps.floatingBallHint.title",
    bodyKey: "onboarding.steps.floatingBallHint.body",
  },
  {
    target: "app",
    titleKey: "onboarding.steps.finish.title",
    bodyKey: "onboarding.steps.finish.body",
  },
];

export const ONBOARDING_WALKTHROUGH_STEP_COUNT =
  ONBOARDING_WALKTHROUGH_STEPS.length;

export function onboardingStepIndex(
  target: OnboardingWalkthroughTarget,
): number {
  return ONBOARDING_WALKTHROUGH_STEPS.findIndex((step) => step.target === target);
}

export const WALKTHROUGH_REMINDERS_STEP_INDEX = onboardingStepIndex(
  "reminders-alerts",
);
export const WALKTHROUGH_FLOATING_BALL_MINIMIZE_STEP_INDEX = onboardingStepIndex(
  "floating-ball-minimize",
);
export const WALKTHROUGH_FLOATING_BALL_STEP_INDEX = onboardingStepIndex(
  "floating-ball",
);
export const WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX = onboardingStepIndex(
  "floating-ball-hint",
);

export function isWalkthroughCompactPreviewStep(stepIndex: number): boolean {
  return (
    stepIndex === WALKTHROUGH_FLOATING_BALL_STEP_INDEX ||
    stepIndex === WALKTHROUGH_FLOATING_BALL_HINT_STEP_INDEX
  );
}
