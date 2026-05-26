import type {
  BuildGearPlan,
  GearAffixOption,
  GearBaseEntry,
  GearCatalogSummary,
  GearCategoryCatalog,
  GearSlotOption,
} from "../src/types";
import type { TFunction } from "i18next";
import { WEAPON_SET_OPTIONS } from "./characterOptions";

export function indexGearCatalog(catalog: GearCatalogSummary) {
  const categoryByName = new Map<string, GearCategoryCatalog>();
  const baseBySlug = new Map<string, GearBaseEntry & { category: string; group: string }>();
  for (const category of catalog.categories) {
    categoryByName.set(category.category, category);
    for (const base of category.bases) {
      baseBySlug.set(base.itemSlug, {
        ...base,
        category: category.category,
        group: category.group,
      });
    }
  }
  return {
    slotOptions: catalog.slotOptions,
    categoryByName,
    baseBySlug,
  };
}

export type GearCatalogIndex = ReturnType<typeof indexGearCatalog>;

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

export function baseEntriesForCategory(
  categoryByName: Map<string, GearCategoryCatalog>,
  category: string,
): GearBaseEntry[] {
  return categoryByName.get(category)?.bases ?? [];
}

export function uniqueGearSlots(slotOptions: GearSlotOption[]): string[] {
  return [...new Set(slotOptions.map((option) => option.slot))];
}

/**
 * Derive the display label / group / category for a 1.0 gear plan from its
 * first resolvable `baseRef` slug. Falls back to the slot id when no base is
 * selected or when the slug is missing from the catalog.
 */
export function derivedGearMeta(
  index: GearCatalogIndex,
  plan: BuildGearPlan,
): { label: string; group: string; category: string; missingRefs: string[] } {
  const missingRefs: string[] = [];
  let label = plan.slot;
  let group = "";
  let category = "";
  for (const slug of plan.baseRefs) {
    const base = index.baseBySlug.get(slug);
    if (base) {
      if (!category) {
        label = base.category;
        category = base.category;
        group = base.group;
      }
    } else {
      missingRefs.push(slug);
    }
  }
  return { label, group, category, missingRefs };
}

export function gearPlanSummaryLabel(
  index: GearCatalogIndex,
  plan: BuildGearPlan,
  t: TFunction,
): string {
  const { label, missingRefs } = derivedGearMeta(index, plan);
  const slotName = label || t("gear.summaryNewSlot");
  if (plan.weaponSet === "set1" || plan.weaponSet === "set2") {
    const setLabel =
      t(
        `characterOptions.weaponSet.${plan.weaponSet}`,
        WEAPON_SET_OPTIONS.find((option) => option.value === plan.weaponSet)
          ?.label ?? plan.weaponSet,
      );
    return t("gear.summaryWithSet", { name: slotName, set: setLabel });
  }
  if (missingRefs.length > 0 && !plan.baseRefs.some((slug) => index.baseBySlug.has(slug))) {
    return `${slotName} ⚠`;
  }
  return slotName;
}

export function gearPlanHasContent(plan: BuildGearPlan): boolean {
  return plan.affixes.length > 0;
}
