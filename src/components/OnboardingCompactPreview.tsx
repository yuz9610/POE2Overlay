import type { CompactAreaToastData } from "./CompactAreaToastView";
import { CompactAreaToastView } from "./CompactAreaToastView";

interface Props {
  showHint: boolean;
  toast: CompactAreaToastData;
}

/** 引導末段：僅在 overlay 區顯示浮球與換區提示示範（非完整 Overlay 內容）。 */
export function OnboardingCompactPreview({ showHint, toast }: Props) {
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
        aria-label="POE 浮球（示範）"
      >
        POE
      </button>
    </div>
  );
}
