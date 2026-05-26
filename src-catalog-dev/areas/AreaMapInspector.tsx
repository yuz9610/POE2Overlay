import { useTranslation } from "react-i18next";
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
  emptyLabel,
}: {
  title: string;
  rewards: Array<DisplayReward | AreaCatalogRewardSummary>;
  emptyLabel: string;
}) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {rewards.length === 0 ? (
          <span className="catalog-dev-empty">{emptyLabel}</span>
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
  const { t } = useTranslation();
  const townName = townNameForArea(area, areas);
  const rewardGroups = groupAreaRewards(area, areas);

  return (
    <>
      <div className="catalog-dev-detail-heading">
        <div>
          <h2>{area.name}</h2>
          <p>
            {t("browse.sectionPrefix", {
              section: area.section,
              type: area.isTown
                ? t("browse.sectionTypeTown")
                : t("browse.sectionTypeMap"),
              order: area.order,
            })}
          </p>
        </div>
        <span>
          {townName ? t("browse.townPrefix", { name: townName }) : t("browse.noTown")}
        </span>
      </div>

      <dl className="catalog-dev-fields">
        <div>
          <dt>{area.isTown ? t("browse.townHintLabel") : t("browse.mapHintLabel")}</dt>
          <dd>{area.hint || t("browse.noHint")}</dd>
        </div>
        {!area.isTown ? (
          <div>
            <dt>{t("browse.townReturnHintLabel")}</dt>
            <dd>{area.townHint || t("browse.noTownHint")}</dd>
          </div>
        ) : null}
        <RewardList
          title={t("browse.mapRewardsLabel")}
          rewards={rewardGroups.mapRewards}
          emptyLabel={t("browse.none")}
        />
        {!area.isTown ? (
          <RewardList
            title={t("browse.townRewardsLabel")}
            rewards={rewardGroups.townRewards}
            emptyLabel={t("browse.none")}
          />
        ) : null}
      </dl>
    </>
  );
}
