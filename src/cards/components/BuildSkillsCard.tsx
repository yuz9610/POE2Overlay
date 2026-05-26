import { useTranslation } from "react-i18next";
import {
  BuildStageAttributesSummary,
  stageAttributesFromSupportTotals,
} from "../../utils/buildDisplay";
import { currentStage } from "../../utils/buildStage";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";
import { BuildSkillLinksList } from "./BuildSkillLinksList";
import { useGemIndex } from "./useGemIndex";

export function BuildSkillsCard({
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
  const gemIndexState = useGemIndex();
  const gemIndex = gemIndexState.status === "ready" ? gemIndexState.index : null;

  const stageAttributes =
    gemIndex && stage?.skillLinks.length
      ? stageAttributesFromSupportTotals(
          gemIndex.sumSupportAttributes(stage.skillLinks),
        )
      : undefined;
  const spiritReservation =
    gemIndex && stage?.skillLinks.length
      ? gemIndex.sumSpiritReservation(stage.skillLinks)
      : { reservationSpirit: 0, extraReservationSpirit: 0 };

  const header = (
    <BuildCardHeader
      label={t("cards.skills.label")}
      center={stage?.label}
      headerMeta={
        stageAttributes ||
        spiritReservation.reservationSpirit > 0 ||
        spiritReservation.extraReservationSpirit > 0 ? (
          <BuildStageAttributesSummary
            attributes={stageAttributes}
            reservationSpirit={spiritReservation.reservationSpirit}
            extraReservationSpirit={spiritReservation.extraReservationSpirit}
          />
        ) : undefined
      }
      expandOn={expandOn}
      onToggleExpand={onToggleExpand}
      onCollapse={onCollapse}
      showActions={!collapsed}
    />
  );

  if (collapsed && onExpand) {
    return (
      <CollapsedBuildCard
        className="build-card build-card--skills"
        onExpand={onExpand}
      >
        {header}
      </CollapsedBuildCard>
    );
  }

  return (
    <section className="build-card build-card--skills">
      {header}
      {gemIndexState.status === "loading" ? (
        <p className="build-card__overview">{t("cards.transition.gemLoading")}</p>
      ) : gemIndexState.status === "error" ? (
        <p className="build-card__overview build-card__overview--error">
          {t("cards.transition.gemFailed", { error: gemIndexState.message })}
        </p>
      ) : stage ? (
        <BuildSkillLinksList stage={stage} gemIndex={gemIndex} />
      ) : (
        <p className="build-card__overview">No skill links configured.</p>
      )}
    </section>
  );
}
