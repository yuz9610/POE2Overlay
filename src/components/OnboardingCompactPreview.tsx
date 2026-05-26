import { useTranslation } from "react-i18next";
import type { CompactAreaToastData } from "./CompactAreaToastView";
import { CompactAreaToastView } from "./CompactAreaToastView";

interface Props {
  showHint: boolean;
  toast: CompactAreaToastData;
}

/** Final walkthrough preview: shows floating ball + zone-change hint demo. */
export function OnboardingCompactPreview({ showHint, toast }: Props) {
  const { t } = useTranslation();
  return (
    <div className="onboarding-compact-preview">
      {showHint ? (
        <div
          className="onboarding-compact-preview__hint-zone"
          data-walkthrough-target="floating-ball-hint"
        >
          <CompactAreaToastView toast={toast} placement="top-left" />
        </div>
      ) : null}
      <button
        type="button"
        className={[
          "floating-ball",
          "floating-ball--top-left",
          showHint ? "floating-ball--with-hint" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        data-walkthrough-target="floating-ball"
        aria-label={t("onboarding.floatingBallSampleAria")}
      >
        POE
      </button>
    </div>
  );
}
