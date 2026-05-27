import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildGearPlan, BuildInfo } from "../src/types";
import type { GearCatalogSummary } from "../src/types";
import { appLog } from "../src/shared/appLog";
import { GearPlanEditForm } from "./GearPlanEditForm";
import {
  gearPlanSummaryLabel,
  indexGearCatalog,
} from "./gearCatalogUtils";
import {
  gearSameAsPreviousStage,
  resolveStageGear,
  setStageGearSameAsPrevious,
} from "../src/utils/buildSchema";
import { useConversionPrefixClass } from "./ConversionDiagnosticsContext";

interface StageGearPanelProps {
  build: BuildInfo;
  stageIndex: number;
  gearCatalog: GearCatalogSummary | null;
  onChange: (build: BuildInfo) => void;
}

function applyStageGear(
  build: BuildInfo,
  stageIndex: number,
  gear: BuildGearPlan[],
): BuildInfo {
  const stages = [...build.stages];
  stages[stageIndex] = {
    ...stages[stageIndex],
    gear,
    gearSameAsPrevious: false,
  };
  return { ...build, stages };
}

function createDefaultGearPlan(
  catalogIndex: ReturnType<typeof indexGearCatalog>,
  existingCount: number,
): BuildGearPlan {
  const defaultOption =
    catalogIndex.slotOptions.find((option) => option.slot === "weapon") ??
    catalogIndex.slotOptions[0];
  return {
    id: `gear-${existingCount + 1}`,
    slot: defaultOption?.slot ?? "weapon",
    categorySlug: defaultOption?.categorySlug,
    baseRefs: [],
    affixes: [],
  };
}

export function StageGearPanel({
  build,
  stageIndex,
  gearCatalog,
  onChange,
}: StageGearPanelProps) {
  const { t } = useTranslation();
  const stage = build.stages[stageIndex];
  const catalogIndex = gearCatalog ? indexGearCatalog(gearCatalog) : null;
  const resolvedGear = resolveStageGear(build, stageIndex);
  const sameAsPrevious = gearSameAsPreviousStage(build, stageIndex);
  const [selectedGearIndex, setSelectedGearIndex] = useState(-1);

  useEffect(() => {
    setSelectedGearIndex(-1);
  }, [stageIndex, stage?.id]);

  useEffect(() => {
    if (selectedGearIndex < 0 && resolvedGear.length > 0) {
      setSelectedGearIndex(0);
    }
    if (selectedGearIndex >= resolvedGear.length) {
      setSelectedGearIndex(Math.max(0, resolvedGear.length - 1));
    }
  }, [resolvedGear, selectedGearIndex]);

  if (!stage) {
    return null;
  }

  const updateGear = (gearIndex: number, plan: BuildGearPlan) => {
    const gear = [...resolvedGear];
    gear[gearIndex] = plan;
    onChange(applyStageGear(build, stageIndex, gear));
  };

  const removeGear = (gearIndex: number) => {
    const nextGear = resolvedGear.filter((_, index) => index !== gearIndex);
    onChange(applyStageGear(build, stageIndex, nextGear));
    if (nextGear.length === 0) {
      setSelectedGearIndex(-1);
      return;
    }
    if (gearIndex < selectedGearIndex) {
      setSelectedGearIndex(selectedGearIndex - 1);
    } else if (gearIndex === selectedGearIndex) {
      setSelectedGearIndex(Math.min(gearIndex, nextGear.length - 1));
    }
  };

  const addGear = () => {
    if (!catalogIndex) {
      return;
    }
    const nextIndex = resolvedGear.length;
    onChange(
      applyStageGear(build, stageIndex, [
        ...resolvedGear,
        createDefaultGearPlan(catalogIndex, resolvedGear.length),
      ]),
    );
    setSelectedGearIndex(nextIndex);
  };

  const selectedPlan =
    selectedGearIndex >= 0 ? resolvedGear[selectedGearIndex] : undefined;

  // Debug trace for correlating the selected gear plan with picker state
  // when catalog/category issues need investigation.
  useEffect(() => {
    if (!selectedPlan) {
      return;
    }
    appLog.debug("bd-ui-gear", "stage.gear.selected", {
      stageIndex,
      stageId: stage?.id ?? null,
      gearIndex: selectedGearIndex,
      gearId: selectedPlan.id ?? null,
      slot: selectedPlan.slot,
      categorySlug: selectedPlan.categorySlug ?? null,
      weaponSet: selectedPlan.weaponSet ?? null,
      baseRefsCount: selectedPlan.baseRefs.length,
      affixesCount: selectedPlan.affixes.length,
      catalogReady: Boolean(catalogIndex),
      catalogSlotOptions: catalogIndex?.slotOptions.length ?? 0,
      catalogCategorySize: catalogIndex?.categoryBySlug.size ?? 0,
    });
  }, [
    stageIndex,
    stage?.id,
    selectedGearIndex,
    selectedPlan,
    catalogIndex,
  ]);

  return (
    <section className="bd-stage-module bd-stage-module--gear">
      <div className="bd-stage-module-header">
        <h3 className="bd-stage-module-title">{t("gear.moduleTitle")}</h3>
        <div className="bd-stage-gear-meta">
          {stageIndex > 0 && (
            <span
              className={
                sameAsPrevious
                  ? "bd-stage-gear-badge bd-stage-gear-badge--same"
                  : "bd-stage-gear-badge bd-stage-gear-badge--diff"
              }
            >
              {sameAsPrevious
                ? t("gear.sameAsPrevious")
                : t("gear.diffFromPrevious")}
            </span>
          )}
          {stageIndex > 0 && (
            <label className="bd-inline-check">
              <input
                type="checkbox"
                checked={sameAsPrevious}
                onChange={(event) =>
                  onChange(
                    setStageGearSameAsPrevious(
                      build,
                      stageIndex,
                      event.target.checked,
                    ),
                  )
                }
              />
              <span>{t("gear.inheritPrevious")}</span>
            </label>
          )}
        </div>
      </div>

      {!catalogIndex ? (
        <p className="bd-catalog-warning">{t("gear.catalogLoading")}</p>
      ) : (
        <>
          <div className="bd-skill-link-selector">
            {resolvedGear.map((plan, gearIndex) => (
                <GearTabButton
                  key={plan.id || `gear-tab-${gearIndex}`}
                  stageIndex={stageIndex}
                  gearIndex={gearIndex}
                  active={gearIndex === selectedGearIndex}
                  label={gearPlanSummaryLabel(catalogIndex, plan, t)}
                  onSelect={() => setSelectedGearIndex(gearIndex)}
                />
              ))}
            <button
              type="button"
              className="bd-skill-link-tab bd-btn-add"
              onClick={addGear}
            >
              {t("gear.addSlot")}
            </button>
          </div>

          {selectedPlan ? (
            <div className="bd-skill-link-detail">
              <GearPlanEditForm
                plan={selectedPlan}
                slotOptions={catalogIndex.slotOptions}
                catalog={catalogIndex}
                stageIndex={stageIndex}
                gearIndex={selectedGearIndex}
                onChange={(plan) => updateGear(selectedGearIndex, plan)}
              />
              <div className="bd-skill-link-detail-actions">
                <button
                  type="button"
                  className="bd-btn-delete"
                  onClick={() => removeGear(selectedGearIndex)}
                >
                  {t("gear.deleteSlot")}
                </button>
              </div>
            </div>
          ) : (
            <p className="bd-stage-module-empty">{t("gear.emptyHint")}</p>
          )}
        </>
      )}
    </section>
  );
}

function GearTabButton({
  stageIndex,
  gearIndex,
  active,
  label,
  onSelect,
}: {
  stageIndex: number;
  gearIndex: number;
  active: boolean;
  label: string;
  onSelect: () => void;
}) {
  const prefix = `stages[${stageIndex}].gear[${gearIndex}]`;
  const issueClass = useConversionPrefixClass(prefix);
  return (
    <button
      type="button"
      className={[
        active ? "bd-skill-link-tab bd-skill-link-tab--active" : "bd-skill-link-tab",
        issueClass,
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={onSelect}
    >
      {label}
    </button>
  );
}
