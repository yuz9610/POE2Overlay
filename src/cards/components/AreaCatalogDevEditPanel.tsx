import { useTranslation } from "react-i18next";
import type { AreaReward } from "../../types";
import type { AreaCatalogSaveStatus } from "../useAreaCatalogDevEdit";

interface Props {
  hint: string;
  rewards: AreaReward[];
  isTown: boolean;
  previousMapName?: string | null;
  saveStatus: AreaCatalogSaveStatus;
  onHintChange: (hint: string) => void;
  onRewardChange: (index: number, patch: Partial<AreaReward>) => void;
  onAddReward: () => void;
  onRemoveReward: (index: number) => void;
}

const PRIORITY_OPTIONS = [
  { value: "", label: "—" },
  { value: "Q", label: "Q" },
  { value: "M", label: "M" },
  { value: "H", label: "H" },
  { value: "O", label: "O" },
];

function useSaveStatusLabel() {
  const { t } = useTranslation();
  return (status: AreaCatalogSaveStatus) => {
    switch (status) {
      case "saving":
        return t("devEdit.saving");
      case "saved":
        return t("devEdit.saved");
      case "error":
        return t("devEdit.error");
      default:
        return "";
    }
  };
}

export function AreaCatalogDevEditPanel({
  hint,
  rewards,
  isTown,
  previousMapName,
  saveStatus,
  onHintChange,
  onRewardChange,
  onAddReward,
  onRemoveReward,
}: Props) {
  const { t } = useTranslation();
  const saveStatusLabel = useSaveStatusLabel();
  const title = (() => {
    if (!isTown) {
      return t("devEdit.titleEditMap");
    }
    const mapName = previousMapName?.trim();
    return mapName
      ? t("devEdit.titleEditTownWithMap", { mapName })
      : t("devEdit.titleEditTownNoMap");
  })();

  return (
    <div className="overlay-card__dev-edit">
      <div className="overlay-card__dev-edit-header">
        <span className="overlay-card__dev-edit-title">{title}</span>
        {saveStatus !== "idle" ? (
          <span
            className={[
              "overlay-card__dev-edit-status",
              saveStatus === "error" ? "overlay-card__dev-edit-status--error" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            {saveStatusLabel(saveStatus)}
          </span>
        ) : null}
      </div>
      <label className="overlay-card__dev-edit-field">
        <span className="overlay-card__dev-edit-label">{t("devEdit.hintLabel")}</span>
        <textarea
          className="overlay-card__dev-edit-textarea"
          value={hint}
          rows={3}
          onChange={(event) => onHintChange(event.target.value)}
        />
      </label>
      <div className="overlay-card__dev-edit-rewards">
        <div className="overlay-card__dev-edit-rewards-header">
          <span className="overlay-card__dev-edit-label">
            {t("devEdit.rewardsLabel")}
          </span>
          <button
            type="button"
            className="overlay-card__dev-edit-add"
            onClick={onAddReward}
          >
            {t("devEdit.addReward")}
          </button>
        </div>
        {rewards.length === 0 ? (
          <p className="overlay-card__dev-edit-empty">{t("devEdit.rewardsEmpty")}</p>
        ) : (
          rewards.map((reward, index) => (
            <div
              key={`dev-reward-${index}`}
              className="overlay-card__dev-edit-reward-row"
            >
              <input
                className="overlay-card__dev-edit-input"
                value={reward.label}
                placeholder={
                  isTown
                    ? t("devEdit.rewardLabelTownPlaceholder")
                    : t("devEdit.rewardLabelMapPlaceholder")
                }
                onChange={(event) =>
                  onRewardChange(index, { label: event.target.value })
                }
              />
              <input
                className="overlay-card__dev-edit-input overlay-card__dev-edit-input--wide"
                value={reward.text}
                placeholder={t("devEdit.rewardTextPlaceholder")}
                onChange={(event) =>
                  onRewardChange(index, { text: event.target.value })
                }
              />
              <select
                className="overlay-card__dev-edit-select"
                value={reward.priority ?? ""}
                onChange={(event) =>
                  onRewardChange(index, { priority: event.target.value })
                }
              >
                {PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value || "none"} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="overlay-card__dev-edit-remove"
                title={t("devEdit.removeReward")}
                onClick={() => onRemoveReward(index)}
              >
                ×
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
