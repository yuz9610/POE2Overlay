import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { currentStage, nextStage } from "../../utils/buildStage";
import {
  computeBuildTransition,
  transitionHasContent,
  transitionHasGemChanges,
} from "../../utils/buildTransition";
import {
  BuildStageAttributesSummary,
  ColoredAttributeDelta,
  parseAttributeTotalsString,
} from "../../utils/buildDisplay";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";
import { TransitionGemLines } from "./TransitionGemLines";
import type { GemReminderConfig } from "../../reminders/types";
import { useGemIndex } from "./useGemIndex";

export function BuildTransitionCard({
  build,
  character,
  gemReminders,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
}: BuildCardProps & { gemReminders: GemReminderConfig[] }) {
  const { t } = useTranslation();
  const gemIndexState = useGemIndex();
  const gemIndex = gemIndexState.status === "ready" ? gemIndexState.index : null;
  const fromStage = currentStage(build, character?.level);
  const toStage = nextStage(build, character?.level);

  const summary = useMemo(() => {
    if (!fromStage || !toStage || !gemIndex) {
      return null;
    }
    return computeBuildTransition(fromStage, toStage, gemIndex, gemReminders);
  }, [fromStage, toStage, gemIndex, gemReminders]);

  const header = (
    <BuildCardHeader
      label={t("cards.transition.label")}
      center={summary?.toStageLabel ?? toStage?.label}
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

  const hasContent = summary && transitionHasContent(summary);
  const hasGemChanges = summary && transitionHasGemChanges(summary);

  return (
    <section className="build-card build-card--transition">
      {header}
      {gemIndexState.status === "loading" ? (
        <p className="build-card__overview">{t("cards.transition.gemLoading")}</p>
      ) : gemIndexState.status === "error" ? (
        <p className="build-card__overview build-card__overview--error">
          {t("cards.transition.gemFailed", { error: gemIndexState.message })}
        </p>
      ) : !toStage ? (
        <p className="build-card__overview">{t("cards.transition.noUpcoming")}</p>
      ) : !hasContent ? (
        <p className="build-card__overview">{t("cards.transition.noChanges")}</p>
      ) : (
        <div className="build-card__transition-body">
          {summary.attributes && (() => {
            const fromTotals = parseAttributeTotalsString(summary.attributes.from);
            const toTotals = parseAttributeTotalsString(summary.attributes.to);
            return (
              <p className="build-card__transition-line build-card__skill-link">
                <span className="build-card__transition-line-label">
                  {t("cards.transition.attributesLine")}
                </span>
                <span className="build-card__transition-line-content">
                  {fromTotals ? (
                    <BuildStageAttributesSummary
                      attributes={fromTotals.attributes}
                      reservationSpirit={fromTotals.reservationSpirit}
                      extraReservationSpirit={fromTotals.extraReservationSpirit}
                    />
                  ) : (
                    summary.attributes.from
                  )}
                  <span className="build-card__transition-arrow" aria-hidden="true">
                    {" → "}
                  </span>
                  {toTotals ? (
                    <BuildStageAttributesSummary
                      attributes={toTotals.attributes}
                      reservationSpirit={toTotals.reservationSpirit}
                      extraReservationSpirit={toTotals.extraReservationSpirit}
                    />
                  ) : (
                    summary.attributes.to
                  )}
                  <ColoredAttributeDelta delta={summary.attributes.delta} />
                </span>
              </p>
            );
          })()}
          {hasGemChanges ? (
            <>
              <TransitionGemLines
                prefix={t("cards.transition.supportsPrefix")}
                lines={summary.supports}
              />
              <TransitionGemLines
                prefix={t("cards.transition.skillsPrefix")}
                lines={summary.skills}
              />
              <TransitionGemLines
                prefix={t("cards.transition.spiritsPrefix")}
                lines={summary.spirits}
              />
            </>
          ) : (
            <p className="build-card__overview">{t("cards.transition.noChanges")}</p>
          )}
        </div>
      )}
    </section>
  );
}
