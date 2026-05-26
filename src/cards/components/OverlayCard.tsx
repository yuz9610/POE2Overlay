import { useTranslation } from "react-i18next";
import type { AreaEvent } from "../../types";
import { PanelChromeActions } from "./PanelChromeActions";
import { formatChapterLabel } from "../../utils/areaDisplay";
import {
  displayableRewards,
  formatRewardText,
  rewardClassName,
} from "../../utils/rewardDisplay";
import { AreaCatalogDevEditPanel } from "./AreaCatalogDevEditPanel";
import { useAreaCatalogDevEdit } from "../useAreaCatalogDevEdit";

interface Props {
  area: AreaEvent;
  devMode?: boolean;
  collapsed?: boolean;
  onExpand?: () => void;
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
  onAreaUpdated?: (area: AreaEvent) => void;
}

export function OverlayCard({
  area,
  devMode = false,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
  onAreaUpdated,
}: Props) {
  const { t } = useTranslation();
  const extraHint = area.extraHint.trim();
  const showExtraHint = extraHint.length > 0;
  const chapterLabel = formatChapterLabel(area.section, t);
  const showActions = !collapsed && !!onCollapse;

  const {
    canEdit,
    editEnabled,
    setEditEnabled,
    draft,
    saveStatus,
    updateHint,
    updateReward,
    addReward,
    removeReward,
  } = useAreaCatalogDevEdit(area, devMode, onAreaUpdated ?? (() => {}));

  const readOnlyHint = area.hint.trim();
  const readOnlyRewards = displayableRewards(area.rewards);
  const showReadOnlyHint = readOnlyHint.length > 0;
  const showReadOnlyRewards = readOnlyRewards.length > 0;
  const showReadOnlyBody =
    !editEnabled &&
    (showReadOnlyHint || showExtraHint || showReadOnlyRewards || !area.hasCustomHint);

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
        {canEdit && showActions ? (
          <button
            type="button"
            className={[
              "overlay-card__dev-edit-toggle",
              editEnabled ? "overlay-card__dev-edit-toggle--on" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            title={
              area.isTown && !area.catalogEditMapName
                ? t("area.devEditDisabled")
                : t("area.devEditTooltip")
            }
            onClick={() => setEditEnabled(!editEnabled)}
          >
            {t("area.devEdit")}
          </button>
        ) : null}
        {showActions && (
          <PanelChromeActions
            expandOn={expandOn}
            onToggleExpand={onToggleExpand}
            onCollapse={onCollapse}
            collapseTitle={t("area.collapseTooltip")}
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
      {editEnabled ? (
        <AreaCatalogDevEditPanel
          hint={draft.hint}
          rewards={draft.rewards}
          isTown={area.isTown}
          previousMapName={area.previousMap}
          saveStatus={saveStatus}
          onHintChange={updateHint}
          onRewardChange={updateReward}
          onAddReward={addReward}
          onRemoveReward={removeReward}
        />
      ) : null}
      {showExtraHint && (
        <p className="overlay-card__hint-text overlay-card__hint-text--build">
          {extraHint}
        </p>
      )}
      {showReadOnlyBody && !editEnabled ? (
        <>
          {showReadOnlyHint && (
            <p className="overlay-card__hint-text">{readOnlyHint}</p>
          )}
          {(showReadOnlyHint || showExtraHint) && showReadOnlyRewards && (
            <hr className="overlay-card__divider" />
          )}
          {showReadOnlyRewards && (
            <ul className="overlay-card__reward-list">
              {readOnlyRewards.map((reward, index) => (
                <li
                  key={`${reward.label}-${reward.text}-${index}`}
                  className={rewardClassName(reward.priority, reward.completed)}
                >
                  {reward.completed ? "✓ " : ""}
                  {formatRewardText(reward, area.isTown ? area.area : null)}
                </li>
              ))}
            </ul>
          )}
          {!showReadOnlyHint && !showExtraHint && !showReadOnlyRewards && (
            <p className="overlay-card__hint-text overlay-card__hint-text--placeholder">
              {area.hint}
            </p>
          )}
        </>
      ) : null}
    </div>
  );
}
