import type {
  AreaCatalogEntrySummary,
  AreaCatalogRewardSummary,
} from "../../src/types";
import { townRewardDisplayLabel } from "../../src/utils/rewardDisplay";

export interface DisplayReward extends AreaCatalogRewardSummary {
  displayLabel: string;
}

export interface AreaRewardGroups {
  mapRewards: DisplayReward[];
  townRewards: DisplayReward[];
}

function matchesTownReward(label: string, townName: string) {
  const trimmed = label.trim();
  const town = townName.trim();
  return (
    town.length > 0 &&
    (trimmed === town ||
      trimmed.startsWith(`${town}-`) ||
      trimmed.startsWith(`${town}(`))
  );
}

export function townNameForArea(
  area: AreaCatalogEntrySummary,
  areas: AreaCatalogEntrySummary[],
) {
  if (area.isTown) {
    return area.name;
  }
  return areas.find((candidate) => candidate.section === area.section && candidate.isTown)
    ?.name;
}

export function groupAreaRewards(
  area: AreaCatalogEntrySummary,
  areas: AreaCatalogEntrySummary[],
): AreaRewardGroups {
  const townName = townNameForArea(area, areas) ?? "";
  const groups: AreaRewardGroups = {
    mapRewards: [],
    townRewards: [],
  };

  for (const reward of area.rewards) {
    const displayReward = {
      ...reward,
      displayLabel: townRewardDisplayLabel(reward.label, townName),
    };
    if (!area.isTown && matchesTownReward(reward.label, townName)) {
      groups.townRewards.push(displayReward);
    } else {
      groups.mapRewards.push(displayReward);
    }
  }

  return groups;
}
