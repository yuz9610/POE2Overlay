import { useMemo } from "react";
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
      label="Transition"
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
        <p className="build-card__overview">Loading gem data…</p>
      ) : gemIndexState.status === "error" ? (
        <p className="build-card__overview build-card__overview--error">
          Gem data failed: {gemIndexState.message}
        </p>
      ) : !toStage ? (
        <p className="build-card__overview">No upcoming stage.</p>
      ) : !hasContent ? (
        <p className="build-card__overview">No transition changes.</p>
      ) : (
        <div className="build-card__transition-body">
          {summary.attributes && (() => {
            const fromTotals = parseAttributeTotalsString(summary.attributes.from);
            const toTotals = parseAttributeTotalsString(summary.attributes.to);
            return (
              <p className="build-card__transition-line build-card__skill-link">
                <span className="build-card__transition-line-label">輔助屬性</span>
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
              <TransitionGemLines prefix="輔助寶石" lines={summary.supports} />
              <TransitionGemLines prefix="技能寶石" lines={summary.skills} />
              <TransitionGemLines prefix="精魂寶石" lines={summary.spirits} />
            </>
          ) : (
            <p className="build-card__overview">No transition changes.</p>
          )}
        </div>
      )}
    </section>
  );
}
