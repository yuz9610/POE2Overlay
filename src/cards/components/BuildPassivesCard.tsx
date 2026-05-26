import { useTranslation } from "react-i18next";
import { PassivePointsSummary } from "../../utils/buildDisplay";
import { currentStage } from "../../utils/buildStage";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";

export function BuildPassivesCard({
  build,
  character,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
}: BuildCardProps) {
  const { t } = useTranslation();
  const stage = currentStage(build, character?.level);

  const header = (
    <BuildCardHeader
      label={t("cards.passives.label")}
      center={stage?.label}
      headerMeta={<PassivePointsSummary points={stage?.passivePoints} />}
      expandOn={expandOn}
      onToggleExpand={onToggleExpand}
      onCollapse={onCollapse}
      showActions={!collapsed}
    />
  );

  if (collapsed && onExpand) {
    return (
      <CollapsedBuildCard
        className="build-card build-card--passives"
        onExpand={onExpand}
      >
        {header}
      </CollapsedBuildCard>
    );
  }

  return (
    <section className="build-card build-card--passives">
      {header}
      {stage?.passives.length ? (
        <ul className="build-card__list">
          {stage.passives.map((passive) => (
            <li key={`${stage.id}-${passive.type}-${passive.name}`}>
              <strong>{passive.name}</strong>
              {passive.note && <span>{passive.note}</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="build-card__overview">
          {t("onboarding.legend.passivesNoPlanText")}
        </p>
      )}
    </section>
  );
}
