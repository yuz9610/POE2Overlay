import type {
  AreaCatalogEntrySummary,
  AreaCatalogRewardSummary,
} from "../../src/types";
import { groupAreaRewards, townNameForArea, type DisplayReward } from "./areaRewardGroups";

interface Props {
  area: AreaCatalogEntrySummary;
  areas: AreaCatalogEntrySummary[];
}

function rewardText(reward: DisplayReward | AreaCatalogRewardSummary) {
  const label = "displayLabel" in reward ? reward.displayLabel : reward.label;
  const priority = reward.priority.trim();
  return `${label}: ${reward.text}${priority ? ` (${priority})` : ""}`;
}

function RewardList({
  title,
  rewards,
}: {
  title: string;
  rewards: Array<DisplayReward | AreaCatalogRewardSummary>;
}) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {rewards.length === 0 ? (
          <span className="catalog-dev-empty">None</span>
        ) : (
          <ul className="catalog-dev-reward-list">
            {rewards.map((reward, index) => (
              <li key={`${reward.label}:${reward.text}:${index}`}>
                {rewardText(reward)}
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

export function AreaMapInspector({ area, areas }: Props) {
  const townName = townNameForArea(area, areas);
  const rewardGroups = groupAreaRewards(area, areas);

  return (
    <>
      <div className="catalog-dev-detail-heading">
        <div>
          <h2>{area.name}</h2>
          <p>
            {area.section} / {area.isTown ? "town" : "map"} / order {area.order}
          </p>
        </div>
        <span>{townName ? `Town: ${townName}` : "No town"}</span>
      </div>

      <dl className="catalog-dev-fields">
        <div>
          <dt>{area.isTown ? "Town default hint" : "Map hint"}</dt>
          <dd>{area.hint || "無 hint"}</dd>
        </div>
        {!area.isTown ? (
          <div>
            <dt>Town return hint</dt>
            <dd>{area.townHint || "無 townHint"}</dd>
          </div>
        ) : null}
        <RewardList title="Map rewards" rewards={rewardGroups.mapRewards} />
        {!area.isTown ? (
          <RewardList title="Town rewards" rewards={rewardGroups.townRewards} />
        ) : null}
      </dl>
    </>
  );
}
