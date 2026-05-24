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

function saveStatusLabel(status: AreaCatalogSaveStatus) {
  switch (status) {
    case "saving":
      return "保存中…";
    case "saved":
      return "已保存";
    case "error":
      return "保存失败";
    default:
      return "";
  }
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
  return (
    <div className="overlay-card__dev-edit">
      <div className="overlay-card__dev-edit-header">
        <span className="overlay-card__dev-edit-title">
          {isTown
            ? previousMapName?.trim()
              ? `编辑回城提示（${previousMapName.trim()}）`
              : "编辑回城提示（需先从 map 进入 town）"
            : "编辑区域 catalog"}
        </span>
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
        <span className="overlay-card__dev-edit-label">Hint</span>
        <textarea
          className="overlay-card__dev-edit-textarea"
          value={hint}
          rows={3}
          onChange={(event) => onHintChange(event.target.value)}
        />
      </label>
      <div className="overlay-card__dev-edit-rewards">
        <div className="overlay-card__dev-edit-rewards-header">
          <span className="overlay-card__dev-edit-label">Rewards</span>
          <button
            type="button"
            className="overlay-card__dev-edit-add"
            onClick={onAddReward}
          >
            + 添加
          </button>
        </div>
        {rewards.length === 0 ? (
          <p className="overlay-card__dev-edit-empty">（无 reward）</p>
        ) : (
          rewards.map((reward, index) => (
            <div
              key={`dev-reward-${index}`}
              className="overlay-card__dev-edit-reward-row"
            >
              <input
                className="overlay-card__dev-edit-input"
                value={reward.label}
                placeholder={isTown ? "NPC" : "标签"}
                onChange={(event) =>
                  onRewardChange(index, { label: event.target.value })
                }
              />
              <input
                className="overlay-card__dev-edit-input overlay-card__dev-edit-input--wide"
                value={reward.text}
                placeholder="说明"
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
                title="删除"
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
