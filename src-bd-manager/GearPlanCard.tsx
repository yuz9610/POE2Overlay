import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildGearPlan } from "../src/types";
import type { GearSlotOption } from "../src/types";
import { WEAPON_SET_OPTIONS } from "./characterOptions";
import { EditModal } from "./components/EditModal";
import { GearPlanEditForm } from "./GearPlanEditForm";
import {
  affixOptionsForCategorySlug,
  derivedGearMeta,
  formatGearAffixLabel,
  sortGearAffixesForDisplay,
  type GearCatalogIndex,
} from "../src/shared/buildDisplay";

interface GearPlanCardProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  catalog: GearCatalogIndex;
  title: string;
  onChange: (plan: BuildGearPlan) => void;
  onRemove?: () => void;
}

function weaponSetDisplay(
  plan: BuildGearPlan,
  t: ReturnType<typeof useTranslation>["t"],
): string | null {
  if (plan.weaponSet === "set1") {
    return t("characterOptions.weaponSet.set1",
      WEAPON_SET_OPTIONS.find((option) => option.value === "set1")?.label ?? "Set1",
    );
  }
  if (plan.weaponSet === "set2") {
    return t("characterOptions.weaponSet.set2",
      WEAPON_SET_OPTIONS.find((option) => option.value === "set2")?.label ?? "Set2",
    );
  }
  return null;
}

export function GearPlanCard({
  plan,
  slotOptions,
  catalog,
  title,
  onChange,
  onRemove,
}: GearPlanCardProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(plan);

  useEffect(() => {
    if (!editing) {
      setDraft(plan);
    }
  }, [plan, editing]);

  const weaponSetLabel = weaponSetDisplay(plan, t);
  const { categorySlug, missingRefs } = derivedGearMeta(catalog, plan);
  const affixCatalog = affixOptionsForCategorySlug(
    catalog.categoryBySlug,
    categorySlug,
  );

  const baseDisplay = plan.baseRefs
    .map((slug) => {
      const entry = catalog.baseBySlug.get(slug);
      return entry ? entry.name : `${slug} ⚠`;
    })
    .join("，");

  // Sort affixes by BD-visible source order so the summary line reads in the
  // same order as the editor sub-tabs (normal → essence → perfect_essence,
  // unknown sources fall to the end).
  const affixDisplay = sortGearAffixesForDisplay(plan.affixes)
    .map((affix) => formatGearAffixLabel(affix, t, affixCatalog))
    .join("，");
  const upgradeAffixDisplay = plan.upgradeByAffix
    ? formatGearAffixLabel(plan.upgradeByAffix, t, affixCatalog)
    : null;

  const confirmEdit = () => {
    onChange(draft);
    setEditing(false);
  };

  return (
    <>
      <article className="bd-gear-plan bd-gear-plan--browse">
        <div className="bd-gear-plan-header">
          <h3>{title}</h3>
          <div className="bd-card-actions-col">
            {onRemove && (
              <button type="button" className="bd-btn-delete" onClick={onRemove}>
                {t("gear.cardDelete")}
              </button>
            )}
            <button
              type="button"
              className="bd-btn-edit"
              onClick={() => {
                setDraft(plan);
                setEditing(true);
              }}
            >
              {t("gear.cardEdit")}
            </button>
          </div>
        </div>
        <div className="bd-gear-plan-summary">
          {plan.baseRefs.length > 0 && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryBase")}</span>
              <span className="bd-gear-plan-summary-value">{baseDisplay}</span>
            </div>
          )}
          {plan.affixes.length > 0 && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryAffixes")}</span>
              <span className="bd-gear-plan-summary-value">{affixDisplay}</span>
            </div>
          )}
          {upgradeAffixDisplay && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryUpgradeDriver")}</span>
              <span className="bd-gear-plan-summary-value">{upgradeAffixDisplay}</span>
            </div>
          )}
          {missingRefs.length > 0 && (
            <div className="bd-gear-plan-summary-row bd-gear-plan-summary-row--warning">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryMissing", "未對應的 baseRef")}</span>
              <span className="bd-gear-plan-summary-value">
                {missingRefs.join("，")}
              </span>
            </div>
          )}
          {weaponSetLabel && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummarySet")}</span>
              <span className="bd-gear-plan-summary-value">{weaponSetLabel}</span>
            </div>
          )}
        </div>
      </article>

      {editing && (
        <EditModal
          open={editing}
          title={t("gear.cardEditTitle", { title })}
          onClose={() => setEditing(false)}
          onConfirm={confirmEdit}
          confirmDisabled={draft.affixes.length === 0}
        >
          <GearPlanEditForm
            plan={draft}
            slotOptions={slotOptions}
            catalog={catalog}
            onChange={setDraft}
          />
        </EditModal>
      )}
    </>
  );
}
