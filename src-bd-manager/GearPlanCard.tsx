import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildGearPlan } from "../src/types";
import type { GearAffixOption, GearSlotOption } from "../src/types";
import { WEAPON_SET_OPTIONS } from "./characterOptions";
import { EditModal } from "./components/EditModal";
import { GearPlanEditForm } from "./GearPlanEditForm";

interface GearPlanCardProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  categoryByName: Map<
    string,
    { category: string; group: string; baseNames: string[]; affixOptions: GearAffixOption[] }
  >;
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
  categoryByName,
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
          {plan.basePool.length > 0 && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryBase")}</span>
              <span className="bd-gear-plan-summary-value">
                {plan.basePool.join("，")}
              </span>
            </div>
          )}
          {plan.affixes.length > 0 && (
            <div className="bd-gear-plan-summary-row">
              <span className="bd-gear-plan-summary-label">{t("gear.cardSummaryAffixes")}</span>
              <span className="bd-gear-plan-summary-value">
                {plan.affixes.map((affix) => affix.label).join("，")}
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
            categoryByName={categoryByName}
            onChange={setDraft}
          />
        </EditModal>
      )}
    </>
  );
}
