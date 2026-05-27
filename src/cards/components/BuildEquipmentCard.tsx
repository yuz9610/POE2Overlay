import { Fragment, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CharacterInfo } from "../../types";
import type { EquipmentRecommendation } from "../../api/tauri";
import { appLog } from "../../shared/appLog";
import {
  affixCatalogOptionsForPlan,
  derivedGearMeta,
  formatGearAffixOverlayLabel,
  formatGearUpgradeByAffixTitle,
  sortGearAffixesForDisplay,
} from "../../shared/buildDisplay";
import { currentStage } from "../../utils/buildStage";
import { gearPlansForStage } from "../../utils/buildGear";
import { BuildCardHeader, CollapsedBuildCard, type BuildCardProps } from "./BuildCardShared";
import { resolveGearVisibility, saveGearVisibility } from "../storage";
import { affixClassName, loadGearRecommendation } from "./equipmentRecommendation";
import {
  buildAffixTierByKey,
  gearAffixTierKey,
  logMissingGearAffixTiers,
} from "./equipmentTierDebug";
import { useGearCatalogIndex } from "./useGearCatalogIndex";

interface BuildEquipmentCardProps extends BuildCardProps {
  character: CharacterInfo | null;
  profileKey: string;
  walkthroughPreviewGearId?: string;
  onContentLayoutChange?: () => void;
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
  onContentLayoutChange,
}: BuildEquipmentCardProps) {
  const { t } = useTranslation();
  const catalogState = useGearCatalogIndex();
  const catalogIndex =
    catalogState.status === "ready" ? catalogState.index : null;
  const stage = currentStage(build, character?.level);
  const gearPlans = useMemo(
    () => gearPlansForStage(build, stage),
    [build, stage],
  );
  const gearIds = useMemo(() => gearPlans.map((gear) => gear.id), [gearPlans]);
  const [recommendations, setRecommendations] = useState<
    Record<string, EquipmentRecommendation>
  >({});
  const [recommendationError, setRecommendationError] = useState<string | null>(null);
  const [visibleGearIds, setVisibleGearIds] = useState<ReadonlySet<string>>(() => {
    if (walkthroughPreviewGearId) {
      return new Set([walkthroughPreviewGearId]);
    }
    return resolveGearVisibility(profileKey, gearIds);
  });

  useEffect(() => {
    if (walkthroughPreviewGearId) {
      setVisibleGearIds(new Set([walkthroughPreviewGearId]));
      return;
    }
    setVisibleGearIds(resolveGearVisibility(profileKey, gearIds));
  }, [walkthroughPreviewGearId, profileKey, gearIds]);

  useEffect(() => {
    onContentLayoutChange?.();
  }, [
    recommendations,
    recommendationError,
    visibleGearIds,
    gearPlans,
    catalogState.status,
    onContentLayoutChange,
  ]);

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

  useEffect(() => {
    if (
      character?.level === undefined ||
      Object.keys(recommendations).length === 0
    ) {
      return;
    }
    logMissingGearAffixTiers(gearPlans, recommendations, character.level);
  }, [character?.level, gearPlans, recommendations]);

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
          const recommendation = recommendations[gear.id];
          const gearLabel =
            recommendation?.slotLabel ??
            (catalogIndex
              ? derivedGearMeta(catalogIndex, gear).label
              : t(`cards.equipment.slot.${gear.slot}`, gear.slot));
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
          {(isLoading || catalogState.status === "loading") && (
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
              if (recommendation?.missingBaseRefs?.length) {
                appLog.warn("build-i030-09", "baseRef.missing", {
                  gear: gear.id,
                  slugs: recommendation.missingBaseRefs,
                });
              }
              const slotTitle =
                recommendation?.slotLabel ??
                (catalogIndex
                  ? derivedGearMeta(catalogIndex, gear).label
                  : t(`cards.equipment.slot.${gear.slot}`, gear.slot));
              const affixCatalog =
                catalogIndex != null
                  ? affixCatalogOptionsForPlan(catalogIndex, gear)
                  : undefined;
              const sortedAffixes = sortGearAffixesForDisplay(gear.affixes);
              const affixTierByKey = buildAffixTierByKey(gear, recommendation);
              const upgradeTarget = gear.upgradeByAffix
                ? formatGearUpgradeByAffixTitle(
                    gear.upgradeByAffix,
                    t,
                    affixCatalog,
                    recommendation?.upgradeAffix?.tierLabel,
                  )
                : "";
              const baseTarget =
                !gear.upgradeByAffix &&
                (recommendation?.baseNames.length
                  ? recommendation.baseNames.join(" / ")
                  : recommendation?.missingBaseRefs?.length
                    ? recommendation.missingBaseRefs.join(" / ")
                    : "");
              return (
                <div className="build-card__gear-block" key={gear.id}>
                  <h2 className="build-card__title">
                    {[slotTitle, upgradeTarget || baseTarget].filter(Boolean).join(" ")}
                  </h2>
                  {sortedAffixes.length > 0 && (
                    <p className="build-card__affix-line">
                      {sortedAffixes.map((affix, index) => {
                        const tierLabel = affixTierByKey.get(gearAffixTierKey(affix)) ?? "";
                        const affixKey = gearAffixTierKey(affix);
                        return (
                          <span className="build-card__affix-unit" key={`${gear.id}-${affixKey}`}>
                            {index > 0 && (
                              <span className="build-card__affix-sep" aria-hidden="true">
                                /
                              </span>
                            )}
                            <span className={affixClassName(affix.generationType)}>
                              <span>
                                {formatGearAffixOverlayLabel(affix, t, affixCatalog)}
                              </span>
                              {tierLabel ? <strong>{tierLabel}</strong> : null}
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
