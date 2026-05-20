import type { AreaEvent } from "../../types";
import { PanelChromeActions } from "./PanelChromeActions";
import { formatChapterLabel } from "../../utils/areaDisplay";
import { formatRewardText, rewardClassName } from "../../utils/rewardDisplay";

interface Props {
  area: AreaEvent;
  collapsed?: boolean;
  onExpand?: () => void;
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
}

export function OverlayCard({
  area,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
}: Props) {
  const hint = area.hint.trim();
  const extraHint = area.extraHint.trim();
  const rewards = area.rewards.filter(
    (reward) => reward.label.trim() || reward.text.trim(),
  );
  const showHint = hint.length > 0;
  const showExtraHint = extraHint.length > 0;
  const showRewards = rewards.length > 0;
  const chapterLabel = formatChapterLabel(area.section);
  const showActions = !collapsed && !!onCollapse;

  const header = (
    <div className="overlay-card__header">
      {chapterLabel ? (
        <span className="overlay-card__chapter">{chapterLabel}</span>
      ) : (
        <span className="overlay-card__chapter" aria-hidden="true" />
      )}
      <span className="overlay-card__area-name">{area.area}</span>
      <div className="overlay-card__header-meta">
        {area.areaLevel != null && (
          <span className="overlay-card__area-level">Lv {area.areaLevel}</span>
        )}
        {showActions && (
          <PanelChromeActions
            expandOn={expandOn}
            onToggleExpand={onToggleExpand}
            onCollapse={onCollapse}
            collapseTitle="收合區域提示"
          />
        )}
      </div>
    </div>
  );

  if (collapsed && onExpand) {
    return (
      <button
        type="button"
        className="overlay-card overlay-card--collapsed"
        onClick={onExpand}
      >
        {header}
      </button>
    );
  }

  return (
    <div className="overlay-card">
      {header}
      {showHint && <p className="overlay-card__hint-text">{hint}</p>}
      {showExtraHint && (
        <p className="overlay-card__hint-text overlay-card__hint-text--build">
          {extraHint}
        </p>
      )}
      {(showHint || showExtraHint) && showRewards && (
        <hr className="overlay-card__divider" />
      )}
      {showRewards && (
        <ul className="overlay-card__reward-list">
          {rewards.map((reward, index) => (
            <li
              key={`${reward.label}-${reward.text}-${index}`}
              className={rewardClassName(reward.priority, reward.completed)}
            >
              {reward.completed ? "✓ " : ""}
              {formatRewardText(reward)}
            </li>
          ))}
        </ul>
      )}
      {!showHint && !showExtraHint && !showRewards && (
        <p className="overlay-card__hint-text overlay-card__hint-text--placeholder">
          {area.hint}
        </p>
      )}
    </div>
  );
}
