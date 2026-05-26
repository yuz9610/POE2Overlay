import { useTranslation } from "react-i18next";
import type { BuildGearPlan } from "../src/types";
import type { GearSlotOption } from "../src/types";
import {
  GEAR_SLOT_OPTIONS,
  WEAPON_SET_OPTIONS,
  type WeaponSetChoice,
} from "./characterOptions";
import { EditableMultiSelectField } from "./components/EditableMultiSelectField";
import {
  affixOptionsForCategory,
  baseEntriesForCategory,
  derivedGearMeta,
  findSlotOption,
  slotLabelOptions,
  type GearCatalogIndex,
} from "./gearCatalogUtils";

interface GearPlanEditFormProps {
  plan: BuildGearPlan;
  slotOptions: GearSlotOption[];
  catalog: GearCatalogIndex;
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

function fallbackAffixLabel(
  modFamily: string,
  t: ReturnType<typeof useTranslation>["t"],
): string {
  return t(`gear.affixLabel.${modFamily}`, modFamily);
}

export function GearPlanEditForm({
  plan,
  slotOptions,
  catalog,
  onChange,
}: GearPlanEditFormProps) {
  const { t } = useTranslation();
  const labelOptions = slotLabelOptions(slotOptions, plan.slot);
  const { label, category } = derivedGearMeta(catalog, plan);
  const affixOptions = affixOptionsForCategory(catalog.categoryByName, category);
  const affixOptionsWithSelected = [
    ...affixOptions,
    ...plan.affixes
      .filter(
        (affix) =>
          !affixOptions.some((option) => option.modFamily === affix.modFamily),
      )
      .map((affix) => ({
        modFamily: affix.modFamily,
        generationType: affix.generationType,
        label: fallbackAffixLabel(affix.modFamily, t),
      })),
  ];
  const baseOptions = baseEntriesForCategory(catalog.categoryByName, category);

  const applySlot = (slot: string) => {
    const nextLabels = slotLabelOptions(slotOptions, slot);
    const nextOption =
      nextLabels.find((option) => option.label === label) ?? nextLabels[0];
    if (!nextOption) {
      onChange({ ...plan, slot, baseRefs: [], affixes: [] });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategory(catalog.categoryByName, nextOption.category).map(
        (entry) => entry.itemSlug,
      ),
    );
    onChange({
      ...plan,
      slot: nextOption.slot,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes: [],
    });
  };

  const applyLabel = (newLabel: string) => {
    const option = findSlotOption(slotOptions, plan.slot, newLabel);
    if (!option) {
      onChange({ ...plan, baseRefs: [], affixes: [] });
      return;
    }
    const allowedSlugs = new Set(
      baseEntriesForCategory(catalog.categoryByName, option.category).map(
        (entry) => entry.itemSlug,
      ),
    );
    onChange({
      ...plan,
      slot: option.slot,
      baseRefs: plan.baseRefs.filter((slug) => allowedSlugs.has(slug)),
      affixes: [],
    });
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
            value={label}
            onChange={(event) => applyLabel(event.target.value)}
          >
            {labelOptions.length === 0 ? (
              <option value={label}>{label || t("gear.labelOptionFallback")}</option>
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
            selected={plan.baseRefs}
            options={baseOptions.map((entry) => ({
              value: entry.itemSlug,
              label: entry.name,
            }))}
            onChange={(baseRefs) => onChange({ ...plan, baseRefs })}
            placeholder={t("gear.fieldBasePlaceholder")}
            emptyLabel={t("gear.fieldBaseEmpty")}
            modalTitle={t("gear.fieldBaseModalTitle")}
            emptyMessage={t("gear.fieldBaseEmptyMessage")}
          />
        )}
        <EditableMultiSelectField
          label={t("gear.fieldAffixLabel")}
          selected={plan.affixes.map((affix) => affix.modFamily)}
          options={affixOptionsWithSelected.map((option) => ({
            value: option.modFamily,
            label: option.label,
          }))}
          onChange={(values) => {
            const affixes = values.map((value) => {
              const option = affixOptionsWithSelected.find(
                (entry) => entry.modFamily === value,
              );
              const existing = plan.affixes.find(
                (entry) => entry.modFamily === value,
              );
              return {
                modFamily: value,
                generationType:
                  option?.generationType ?? existing?.generationType ?? "prefix",
              };
            });
            onChange({ ...plan, affixes });
          }}
          placeholder={t("gear.fieldAffixPlaceholder")}
          emptyLabel={t("gear.fieldAffixEmpty")}
          modalTitle={t("gear.fieldAffixModalTitle")}
          emptyMessage={
            category
              ? t("gear.fieldAffixEmptyMessageWithCategory")
              : t("gear.fieldAffixEmptyMessageNoCategory")
          }
          requireSelection
        />
      </div>
    </div>
  );
}
