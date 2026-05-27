import type {
  BuildGearPlan,
  GearAffixOption,
  GearBaseEntry,
  GearCatalogSummary,
  GearCategoryCatalog,
} from "../../types";

export function indexGearCatalog(catalog: GearCatalogSummary) {
  const categoryBySlug = new Map<string, GearCategoryCatalog>();
  const categoryByName = new Map<string, GearCategoryCatalog>();
  const baseBySlug = new Map<
    string,
    GearBaseEntry & { category: string; group: string; categorySlug: string }
  >();
  for (const category of catalog.categories) {
    categoryBySlug.set(category.categorySlug, category);
    categoryByName.set(category.category, category);
    for (const base of category.bases) {
      baseBySlug.set(base.itemSlug, {
        ...base,
        category: category.category,
        group: category.group,
        categorySlug: category.categorySlug,
      });
    }
  }
  return {
    slotOptions: catalog.slotOptions,
    categoryBySlug,
    categoryByName,
    baseBySlug,
  };
}

export type GearCatalogIndex = ReturnType<typeof indexGearCatalog>;

export function affixOptionsForCategorySlug(
  categoryBySlug: Map<string, GearCategoryCatalog>,
  categorySlug: string,
): GearAffixOption[] {
  return categoryBySlug.get(categorySlug)?.affixOptions ?? [];
}

export function derivedGearMeta(
  index: GearCatalogIndex,
  plan: BuildGearPlan,
): {
  label: string;
  group: string;
  category: string;
  categorySlug: string;
  missingRefs: string[];
} {
  const missingRefs: string[] = [];

  if (plan.categorySlug) {
    const entry = index.categoryBySlug.get(plan.categorySlug);
    if (entry) {
      for (const slug of plan.baseRefs) {
        if (!index.baseBySlug.has(slug)) {
          missingRefs.push(slug);
        }
      }
      return {
        label: entry.category,
        group: entry.group,
        category: entry.category,
        categorySlug: entry.categorySlug,
        missingRefs,
      };
    }
  }

  for (const slug of plan.baseRefs) {
    const base = index.baseBySlug.get(slug);
    if (!base) {
      missingRefs.push(slug);
      continue;
    }
    return {
      label: base.category,
      group: base.group,
      category: base.category,
      categorySlug: base.categorySlug,
      missingRefs: plan.baseRefs.filter((s) => !index.baseBySlug.has(s)),
    };
  }

  const defaultOption = index.slotOptions.find(
    (option) => option.slot === plan.slot,
  );
  if (defaultOption) {
    return {
      label: defaultOption.category,
      group: defaultOption.group,
      category: defaultOption.category,
      categorySlug: defaultOption.categorySlug,
      missingRefs,
    };
  }
  return {
    label: plan.slot,
    group: "",
    category: "",
    categorySlug: "",
    missingRefs,
  };
}

export function affixCatalogOptionsForPlan(
  index: GearCatalogIndex,
  plan: BuildGearPlan,
): GearAffixOption[] {
  const { categorySlug } = derivedGearMeta(index, plan);
  if (!categorySlug) {
    return [];
  }
  return affixOptionsForCategorySlug(index.categoryBySlug, categorySlug);
}
