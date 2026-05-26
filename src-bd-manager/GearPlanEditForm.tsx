import { useTranslation } from "react-i18next";
import type { BuildGearAffix, BuildGearPlan } from "../src/types";
import type { GearAffixOption, GearSlotOption } from "../src/types";
import {
  GEAR_SLOT_OPTIONS,
  WEAPON_SET_OPTIONS,
  type WeaponSetChoice,
} from "./characterOptions";
import { EditableMultiSelectField } from "./components/EditableMultiSelectField";
import {
  affixOptionsForCategory,
  baseNameOptionsForCategory,
  findSlotOption,
  slotLabelOptions,
} from "./gearCatalogUtils";

interface GearPlanEditFormProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  categoryByName: Map<
    string,
    { category: string; group: string; baseNames: string[]; affixOptions: GearAffixOption[] }
  >;
  onChange: (plan: BuildGearPlan) => void;
}

function weaponSetChoice(plan: BuildGearPlan): WeaponSetChoice {
  if (plan.weaponSet === "set2") {
    return "set2";
  }
  if (plan.weaponSet === "set1") {
    return "set1";
  }
  return "none";
}

function applyWeaponSetChoice(
  plan: BuildGearPlan,
  choice: WeaponSetChoice,
): BuildGearPlan {
  if (choice === "none") {
    return { ...plan, weaponSet: undefined };
  }
  return { ...plan, weaponSet: choice };
}

function isWeaponLikeSlot(slot: string): boolean {
  return slot === "weapon" || slot === "offhand";
}

export function GearPlanEditForm({
  plan,
  slotOptions,
  categoryByName,
  onChange,
}: GearPlanEditFormProps) {
  const { t } = useTranslation();
  const labelOptions = slotLabelOptions(slotOptions, plan.slot);
  const affixOptions = affixOptionsForCategory(categoryByName, plan.category);
  const baseOptions = baseNameOptionsForCategory(categoryByName, plan.category);

  const applySlot = (slot: string) => {
    const nextLabels = slotLabelOptions(slotOptions, slot);
    const nextOption =
      nextLabels.find((option) => option.label === plan.label) ?? nextLabels[0];
    if (!nextOption) {
      onChange({ ...plan, slot });
      return;
    }
    onChange({
      ...plan,
      slot: nextOption.slot,
      label: nextOption.label,
      group: nextOption.group,
      category: nextOption.category,
      basePool: plan.basePool.filter((name) =>
        baseNameOptionsForCategory(categoryByName, nextOption.category).includes(
          name,
        ),
      ),
      affixes: [],
    });
  };

  const applyLabel = (label: string) => {
    const option = findSlotOption(slotOptions, plan.slot, label);
    if (!option) {
      onChange({ ...plan, label });
      return;
    }
    onChange({
      ...plan,
      slot: option.slot,
      label: option.label,
      group: option.group,
      category: option.category,
      basePool: plan.basePool.filter((name) =>
        baseNameOptionsForCategory(categoryByName, option.category).includes(
          name,
        ),
      ),
      affixes: [],
    });
  };

  const setAffixesFromLabels = (labels: string[]) => {
    const affixes: BuildGearAffix[] = labels
      .map((label) => affixOptions.find((entry) => entry.label === label))
      .filter((entry): entry is GearAffixOption => !!entry)
      .map((option) => ({
        label: option.label,
        modFamily: option.modFamily,
        generationType: option.generationType,
      }));
    onChange({ ...plan, affixes });
  };

  return (
    <div className="bd-gear-plan-edit">
      <div className="bd-gear-plan-meta bd-detail-grid">
        <label className="bd-field">
          <span>{t("gear.fieldSlot")}</span>
          <select value={plan.slot} onChange={(event) => applySlot(event.target.value)}>
            {GEAR_SLOT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {t(`characterOptions.gearSlot.${option.value}`, option.label)}
              </option>
            ))}
          </select>
        </label>
        <label className="bd-field">
          <span>{t("gear.fieldLabel")}</span>
          <select
            value={plan.label}
            onChange={(event) => applyLabel(event.target.value)}
          >
            {labelOptions.length === 0 ? (
              <option value={plan.label}>{plan.label || t("gear.labelOptionFallback")}</option>
            ) : (
              labelOptions.map((option) => (
                <option key={`${option.slot}-${option.label}`} value={option.label}>
                  {option.label}
                </option>
              ))
            )}
          </select>
        </label>
        {isWeaponLikeSlot(plan.slot) && (
          <label className="bd-field">
            <span>{t("gear.fieldWeaponSet")}</span>
            <select
              value={weaponSetChoice(plan)}
              onChange={(event) =>
                onChange(
                  applyWeaponSetChoice(
                    plan,
                    event.target.value as WeaponSetChoice,
                  ),
                )
              }
            >
              {WEAPON_SET_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(`characterOptions.weaponSet.${option.value}`, option.label)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="bd-gear-plan-fields">
        {baseOptions.length > 0 && (
          <EditableMultiSelectField
            label={t("gear.fieldBaseLabel")}
            selected={plan.basePool}
            options={baseOptions.map((name) => ({ value: name, label: name }))}
            onChange={(basePool) => onChange({ ...plan, basePool })}
            placeholder={t("gear.fieldBasePlaceholder")}
            emptyLabel={t("gear.fieldBaseEmpty")}
            modalTitle={t("gear.fieldBaseModalTitle")}
            emptyMessage={t("gear.fieldBaseEmptyMessage")}
          />
        )}
        <EditableMultiSelectField
          label={t("gear.fieldAffixLabel")}
          selected={plan.affixes.map((affix) => affix.label)}
          options={affixOptions.map((option) => ({
            value: option.label,
            label: option.label,
          }))}
          onChange={setAffixesFromLabels}
          placeholder={t("gear.fieldAffixPlaceholder")}
          emptyLabel={t("gear.fieldAffixEmpty")}
          modalTitle={t("gear.fieldAffixModalTitle")}
          emptyMessage={
            plan.category
              ? t("gear.fieldAffixEmptyMessageWithCategory")
              : t("gear.fieldAffixEmptyMessageNoCategory")
          }
          requireSelection
        />
      </div>
    </div>
  );
}
