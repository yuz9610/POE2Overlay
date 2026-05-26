import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildGearAffix, BuildGearPlan } from "../src/types";
import type { GearSlotOption, ModifierSourceType } from "../src/types";
import { WEAPON_SET_OPTIONS } from "./characterOptions";
import { EditModal } from "./components/EditModal";
import { GearPlanEditForm } from "./GearPlanEditForm";
import {
  affixOptionsForCategorySlug,
  BD_MANAGER_MODIFIER_SOURCES,
  derivedGearMeta,
  type GearCatalogIndex,
} from "./gearCatalogUtils";

const SOURCE_TYPE_I18N_KEY: Record<ModifierSourceType, string> = {
  normal: "normal",
  essence: "essence",
  perfect_essence: "perfectEssence",
  desecrated: "desecrated",
};

function affixBadgeLabel(
  affix: BuildGearAffix,
  t: ReturnType<typeof useTranslation>["t"],
): string | null {
  if (!affix.sourceType) {
    return null;
  }
  const i18nKey = SOURCE_TYPE_I18N_KEY[affix.sourceType];
  if (!i18nKey) {
    return null;
  }
  return t(`modifierSource.${i18nKey}`);
}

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

function fallbackAffixLabel(
  modFamily: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return t(`gear.affixLabel.${modFamily}`, modFamily);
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
  const sortedAffixes = [...plan.affixes].sort((left, right) => {
    const leftRank = left.sourceType
      ? BD_MANAGER_MODIFIER_SOURCES.indexOf(left.sourceType)
      : -1;
    const rightRank = right.sourceType
      ? BD_MANAGER_MODIFIER_SOURCES.indexOf(right.sourceType)
      : -1;
    return leftRank - rightRank;
  });
  const affixDisplay = sortedAffixes
    .map((affix) => {
      // I032-04 follow-up 4: prefer matching by `template` (the locale-stable
      // "詞綴" identity) because one `modFamily` can expand into multiple
      // templates. Fall back to `modFamily` for legacy 1.0 builds that pre-
      // date the `template` field.
      const matched =
        (affix.template &&
          affixCatalog.find(
            (option) =>
              option.template === affix.template &&
              (affix.sourceType
                ? option.sourceType === affix.sourceType
                : true),
          )) ||
        affixCatalog.find(
          (option) =>
            option.modFamily === affix.modFamily &&
            (affix.sourceType ? option.sourceType === affix.sourceType : true),
        );
      const baseLabel =
        matched?.label ?? affix.template ?? fallbackAffixLabel(affix.modFamily, t);
      const badge = affixBadgeLabel(affix, t);
      return badge ? `[${badge}] ${baseLabel}` : baseLabel;
    })
    .join("，");
  const upgradeAffixDisplay = plan.upgradeByAffix
    ? (() => {
        const matched =
          (plan.upgradeByAffix.template &&
            affixCatalog.find(
              (option) =>
                option.template === plan.upgradeByAffix?.template &&
                (plan.upgradeByAffix?.sourceType
                  ? option.sourceType === plan.upgradeByAffix.sourceType
                  : true),
            )) ||
          affixCatalog.find(
            (option) =>
              option.modFamily === plan.upgradeByAffix?.modFamily &&
              (plan.upgradeByAffix?.sourceType
                ? option.sourceType === plan.upgradeByAffix.sourceType
                : true),
          );
        const baseLabel =
          matched?.label ??
          plan.upgradeByAffix.template ??
          fallbackAffixLabel(plan.upgradeByAffix.modFamily, t);
        const badge = affixBadgeLabel(plan.upgradeByAffix, t);
        return badge ? `[${badge}] ${baseLabel}` : baseLabel;
      })()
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
