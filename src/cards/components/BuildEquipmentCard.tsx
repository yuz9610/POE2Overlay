import { Fragment, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CharacterInfo } from "../../types";
import type { EquipmentRecommendation } from "../../api/tauri";
import { appLog } from "../../shared/appLog";
import { currentStage } from "../../utils/buildStage";
import { gearPlansForStage } from "../../utils/buildGear";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";
import { loadGearVisibility, saveGearVisibility } from "../storage";
import { affixClassName, affixRecommendationMap, loadGearRecommendation } from "./equipmentRecommendation";

interface BuildEquipmentCardProps extends BuildCardProps {
  character: CharacterInfo | null;
  profileKey: string;
  walkthroughPreviewGearId?: string;
}

function affixDisplayLabel(
  modFamily: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return t(`cards.equipment.affixLabel.${modFamily}`, modFamily);
}

export function BuildEquipmentCard({
  build,
  character,
  profileKey,
  walkthroughPreviewGearId,
  collapsed = false,
  onExpand,
  expandOn,
  onToggleExpand,
  onCollapse,
}: BuildEquipmentCardProps) {
  const { t } = useTranslation();
  const stage = currentStage(build, character?.level);
  const gearPlans = useMemo(
    () => gearPlansForStage(build, stage),
    [build, stage],
  );
  const [recommendations, setRecommendations] = useState<
    Record<string, EquipmentRecommendation>
  >({});
  const [recommendationError, setRecommendationError] = useState<string | null>(null);
  const [visibleGearIds, setVisibleGearIds] = useState<ReadonlySet<string>>(() => {
    if (walkthroughPreviewGearId) {
      return new Set([walkthroughPreviewGearId]);
    }
    return loadGearVisibility(profileKey);
  });

  useEffect(() => {
    if (walkthroughPreviewGearId) {
      setVisibleGearIds(new Set([walkthroughPreviewGearId]));
      return;
    }
    setVisibleGearIds(loadGearVisibility(profileKey));
  }, [walkthroughPreviewGearId, profileKey]);

  function toggleGearVisibility(gearId: string) {
    setVisibleGearIds((current) => {
      const next = new Set(current);
      if (next.has(gearId)) {
        next.delete(gearId);
      } else {
        next.add(gearId);
      }
      if (!walkthroughPreviewGearId) {
        saveGearVisibility(profileKey, next);
      }
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    if (!gearPlans.length || character?.level === undefined) {
      setRecommendations({});
      setRecommendationError(null);
      return () => {
        cancelled = true;
      };
    }

    void Promise.all(
      gearPlans.map(async (gear) => [
        gear.id,
        await loadGearRecommendation(gear, character.level),
      ] as const),
    )
      .then((entries) => {
        if (!cancelled) {
          setRecommendationError(null);
          setRecommendations(Object.fromEntries(entries));
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setRecommendationError(String(error));
          setRecommendations({});
        }
      });

    return () => {
      cancelled = true;
    };
  }, [character?.level, build, stage, gearPlans]);

  const isLoading =
    character?.level !== undefined &&
    gearPlans.some((gear) => !recommendations[gear.id]);

  const headerMeta =
    gearPlans.length > 0 ? (
      <span
        className="build-card__gear-toggle-list"
        aria-label={t("cards.equipment.gearVisibilityAria")}
      >
        {gearPlans.map((gear, index) => {
          const isVisible = visibleGearIds.has(gear.id);
          const gearLabel =
            recommendations[gear.id]?.slotLabel ??
            t(`cards.equipment.slot.${gear.slot}`, gear.slot);
          return (
            <Fragment key={gear.id}>
              {index > 0 && (
                <span className="build-card__gear-toggle-sep" aria-hidden="true">
                  /
                </span>
              )}
              {collapsed ? (
                <span className="build-card__gear-toggle">{gearLabel}</span>
              ) : (
                <button
                  type="button"
                  className={`build-card__gear-toggle${
                    isVisible ? " build-card__gear-toggle--visible" : ""
                  }`}
                  aria-pressed={isVisible}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleGearVisibility(gear.id);
                  }}
                >
                  {gearLabel}
                </button>
              )}
            </Fragment>
          );
        })}
      </span>
    ) : undefined;

  const header = (
    <BuildCardHeader
      label={t("cards.equipment.label")}
      headerMeta={headerMeta}
      expandOn={expandOn}
      onToggleExpand={onToggleExpand}
      onCollapse={onCollapse}
      showActions={!collapsed}
    />
  );

  if (collapsed && onExpand) {
    return (
      <CollapsedBuildCard
        className="build-card build-card--equipment"
        onExpand={onExpand}
      >
        {header}
      </CollapsedBuildCard>
    );
  }

  return (
    <section className="build-card build-card--equipment">
      {header}
      {gearPlans.length > 0 ? (
        <>
          {isLoading && (
            <p className="build-card__overview">
              {recommendationError
                ? t("cards.equipment.loadingFailed", {
                    error: recommendationError,
                  })
                : t("cards.equipment.loading")}
            </p>
          )}
          {gearPlans
            .filter((gear) => visibleGearIds.has(gear.id))
            .map((gear) => {
              const recommendation = recommendations[gear.id];
              const affixRecommendations = affixRecommendationMap(recommendation);
              if (recommendation?.missingBaseRefs?.length) {
                appLog.warn("build-i030-09", "baseRef.missing", {
                  gear: gear.id,
                  slugs: recommendation.missingBaseRefs,
                });
              }
              const slotTitle =
                recommendation?.slotLabel ??
                t(`cards.equipment.slot.${gear.slot}`, gear.slot);
              const upgradeAffix = recommendation?.upgradeAffix;
              const upgradeTarget = upgradeAffix
                ? [
                    affixDisplayLabel(upgradeAffix.modFamily, t),
                    upgradeAffix.tierLabel ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                : "";
              return (
                <div className="build-card__gear-block" key={gear.id}>
                  <h2 className="build-card__title">
                    {[
                      slotTitle,
                      upgradeTarget ||
                      (recommendation?.baseNames.length
                        ? recommendation.baseNames.join(" / ")
                        : recommendation?.missingBaseRefs?.length
                          ? recommendation.missingBaseRefs.join(" / ")
                          : ""),
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  </h2>
                  {gear.affixes.length > 0 && (
                    <p className="build-card__affix-line">
                      {gear.affixes.map((affix, index) => {
                        const tierLabel =
                          affixRecommendations.get(affix.modFamily)?.tierLabel ?? "";
                        return (
                          <span
                            className="build-card__affix-unit"
                            key={`${gear.id}-${affix.modFamily}`}
                          >
                            {index > 0 && (
                              <span className="build-card__affix-sep" aria-hidden="true">
                                /
                              </span>
                            )}
                            <span className={affixClassName(affix.generationType)}>
                              <span>
                                {affixDisplayLabel(affix.modFamily, t)}
                              </span>
                              {tierLabel && <strong>{tierLabel}</strong>}
                            </span>
                          </span>
                        );
                      })}
                    </p>
                  )}
                </div>
              );
            })}
        </>
      ) : (
        <p className="build-card__overview">{t("cards.equipment.noPlan")}</p>
      )}
    </section>
  );
}
