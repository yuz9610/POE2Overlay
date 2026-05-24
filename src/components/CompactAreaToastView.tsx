import { forwardRef, type CSSProperties } from "react";
import type { FloatingHintPlacement } from "../app/floatingHintLayout";
import type { AreaReward } from "../types";
import { formatRewardText, rewardClassName } from "../utils/rewardDisplay";

export interface CompactAreaToastData {
  key: string;
  area: string;
  isTown: boolean;
  areaLevel?: number | null;
  hint: string;
  extraHint: string;
  rewards?: AreaReward[];
}

interface Props {
  toast: CompactAreaToastData;
  placement?: FloatingHintPlacement;
  maxWidth?: number;
  maxHeight?: number;
  measure?: boolean;
}

export const CompactAreaToastView = forwardRef<HTMLDivElement, Props>(
  function CompactAreaToastView(
    { toast, placement = "bottom-right", maxWidth, maxHeight, measure = false },
    ref,
  ) {
    const className = [
      "compact-area-toast",
      `compact-area-toast--${placement}`,
      measure ? "compact-area-toast--measure" : "",
    ]
      .filter(Boolean)
      .join(" ");

    const showHint = toast.hint.length > 0;
    const showExtraHint = toast.extraHint.length > 0;
    const rewards = toast.rewards ?? [];
    const showRewards = rewards.length > 0;

    return (
      <div
        ref={ref}
        className={className}
        role={measure ? undefined : "status"}
        aria-live={measure ? undefined : "polite"}
        style={
          {
            maxWidth: maxWidth ? `${maxWidth}px` : undefined,
            maxHeight: maxHeight ? `${maxHeight}px` : undefined,
          } satisfies CSSProperties
        }
      >
        <div className="compact-area-toast__header">
          <span className="compact-area-toast__area">{toast.area}</span>
          {toast.areaLevel != null && (
            <span className="compact-area-toast__level">Lv {toast.areaLevel}</span>
          )}
        </div>
        {showHint ? (
          <p className="compact-area-toast__hint">{toast.hint}</p>
        ) : null}
        {showExtraHint ? (
          <p className="compact-area-toast__hint compact-area-toast__hint--build">
            {toast.extraHint}
          </p>
        ) : null}
        {(showHint || showExtraHint) && showRewards ? (
          <hr className="compact-area-toast__divider" />
        ) : null}
        {showRewards ? (
          <ul className="compact-area-toast__reward-list">
            {rewards.map((reward, index) => (
              <li
                key={`${reward.label}-${reward.text}-${index}`}
                className={rewardClassName(reward.priority, reward.completed)}
              >
                {reward.completed ? "✓ " : ""}
                {formatRewardText(reward, toast.isTown ? toast.area : null)}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  },
);
