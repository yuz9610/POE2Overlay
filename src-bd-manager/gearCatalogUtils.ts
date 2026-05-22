import type {
  BuildGearPlan,
  GearAffixOption,
  GearCatalogSummary,
  GearCategoryCatalog,
  GearSlotOption,
} from "../src/types";
import { WEAPON_SET_OPTIONS } from "./characterOptions";

export function indexGearCatalog(catalog: GearCatalogSummary) {
  const categoryByName = new Map<string, GearCategoryCatalog>();
  for (const category of catalog.categories) {
    categoryByName.set(category.category, category);
  }
  return {
    slotOptions: catalog.slotOptions,
    categoryByName,
  };
}

export function slotLabelOptions(
  slotOptions: GearSlotOption[],
  slot: string,
): GearSlotOption[] {
  return slotOptions.filter((option) => option.slot === slot);
}

export function findSlotOption(
  slotOptions: GearSlotOption[],
  slot: string,
  label: string,
): GearSlotOption | undefined {
  return slotOptions.find(
    (option) => option.slot === slot && option.label === label,
  );
}

export function affixOptionsForCategory(
  categoryByName: Map<string, GearCategoryCatalog>,
  category: string,
): GearAffixOption[] {
  return categoryByName.get(category)?.affixOptions ?? [];
}

export function baseNameOptionsForCategory(
  categoryByName: Map<string, GearCategoryCatalog>,
  category: string,
): string[] {
  return categoryByName.get(category)?.baseNames ?? [];
}

export function uniqueGearSlots(slotOptions: GearSlotOption[]): string[] {
  return [...new Set(slotOptions.map((option) => option.slot))];
}

export function gearPlanSummaryLabel(plan: BuildGearPlan): string {
  const slotName = plan.label || plan.slot || "新槽位";
  if (plan.weaponSet === "set1" || plan.weaponSet === "set2") {
    const setLabel =
      WEAPON_SET_OPTIONS.find((option) => option.value === plan.weaponSet)
        ?.label ?? plan.weaponSet;
    return `${slotName} - ${setLabel}`;
  }
  return slotName;
}

export function gearPlanHasContent(plan: BuildGearPlan): boolean {
  return plan.affixes.length > 0;
}
