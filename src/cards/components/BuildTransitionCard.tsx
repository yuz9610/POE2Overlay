import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { currentStage } from "../../utils/buildStage";
import {
  isStructuredStageTransition,
  transitionHasDisplayContent,
} from "../../utils/stageSkillTransition";
import {
  resolveDisplayTransitionForStage,
  StageTransitionContent,
} from "../../shared/buildDisplay";
import { warnMissingOverlayTransition } from "../../utils/buildTransition";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";
import { useGemIndex } from "./useGemIndex";

export function BuildTransitionCard({
  build,
  character,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
}: BuildCardProps) {
  const { t } = useTranslation();
  const gemIndexState = useGemIndex();
  const gemIndex = gemIndexState.status === "ready" ? gemIndexState.index : null;
  const stage = currentStage(build, character?.level);
  const transitionMissing =
    !!stage && !!gemIndex && !isStructuredStageTransition(stage.transition);

  useEffect(() => {
    if (transitionMissing && stage) {
      warnMissingOverlayTransition(stage.id);
    }
  }, [transitionMissing, stage]);

  const transition = useMemo(() => {
    if (!stage || !gemIndex) {
      return null;
    }
    if (!isStructuredStageTransition(stage.transition)) {
      return null;
    }
    return resolveDisplayTransitionForStage(build, stage, gemIndex);
  }, [build, stage, gemIndex]);

  const header = (
    <BuildCardHeader
      label={t("cards.transition.label")}
      center={stage?.label}
      expandOn={expandOn}
      onToggleExpand={onToggleExpand}
      onCollapse={onCollapse}
      showActions={!collapsed}
    />
  );

  if (collapsed && onExpand) {
    return (
      <CollapsedBuildCard
        className="build-card build-card--transition"
        onExpand={onExpand}
      >
        {header}
      </CollapsedBuildCard>
    );
  }

  const hasContent = transition && transitionHasDisplayContent(transition);

  return (
    <section className="build-card build-card--transition">
      {header}
      {gemIndexState.status === "loading" ? (
        <p className="build-card__overview">{t("cards.transition.gemLoading")}</p>
      ) : gemIndexState.status === "error" ? (
        <p className="build-card__overview build-card__overview--error">
          {t("cards.transition.gemFailed", { error: gemIndexState.message })}
        </p>
      ) : !stage ? (
        <p className="build-card__overview">{t("cards.transition.noStage")}</p>
      ) : transitionMissing ? (
        <p className="build-card__overview build-card__overview--error">
          {t("cards.transition.missing")}
        </p>
      ) : !hasContent ? (
        <p className="build-card__overview">{t("cards.transition.noChanges")}</p>
      ) : (
        <div className="build-card__transition-body">
          <StageTransitionContent
            transition={transition}
            gemIndex={gemIndex}
            attributesLabel={t("cards.transition.attributesLine")}
            supportsPrefix={t("cards.transition.supportsPrefix")}
            skillsPrefix={t("cards.transition.skillsPrefix")}
            spiritsPrefix={t("cards.transition.spiritsPrefix")}
          />
        </div>
      )}
    </section>
  );
}
