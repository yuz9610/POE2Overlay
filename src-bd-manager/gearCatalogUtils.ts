import type {
  BuildGearAffix,
  BuildGearPlan,
  GearAffixOption,
  GearBaseEntry,
  GearCatalogSummary,
  GearCategoryCatalog,
  GearSlotOption,
  ModifierSourceType,
} from "../src/types";
import type { TFunction } from "i18next";
import { WEAPON_SET_OPTIONS } from "./characterOptions";

/**
 * BD Manager affix picker source ordering. Stays in sync with
 * `BD_MANAGER_MODIFIER_SOURCES` in `src-tauri/src/bd_catalog.rs`:
 * `desecrated` is intentionally absent from this round of UI work.
 *
 * Used by the affix picker modal to sort options so the same `(source,
 * generation_type)` block stays contiguous (e.g. all `[基礎 前綴]` rows first,
 * then `[基礎 後綴]`, then essence, …).
 */
export const BD_MANAGER_MODIFIER_SOURCES: readonly ModifierSourceType[] = [
  "normal",
  "essence",
  "perfect_essence",
] as const;

/**
 * Stable ordering for generation types inside the affix picker modal.
 * Prefix before suffix mirrors the poe2db tree layout and the previous tab UI.
 */
export const AFFIX_GENERATION_TYPES = ["prefix", "suffix"] as const;
export type AffixGenerationType = (typeof AFFIX_GENERATION_TYPES)[number];

/**
 * Map a `(sourceType, generationType)` pair to the i18n key suffix that
 * surfaces the localized "基礎 前綴" / "Essence Suffix" / … label. Mirrors the
 * `gear.affixSubTab.*` translation bundle, which is reused as a label prefix
 * by the single-field affix picker (I032-04 follow-up 5).
 */
export function affixSubTabI18nKey(
  sourceType: ModifierSourceType,
  generationType: AffixGenerationType,
): string {
  const key = `${sourceType}-${generationType}` as const;
  switch (key) {
    case "normal-prefix":
      return "normalPrefix";
    case "normal-suffix":
      return "normalSuffix";
    case "essence-prefix":
      return "essencePrefix";
    case "essence-suffix":
      return "essenceSuffix";
    case "perfect_essence-prefix":
      return "perfectEssencePrefix";
    case "perfect_essence-suffix":
      return "perfectEssenceSuffix";
    default:
      return key;
  }
}

/**
 * Stable, unique multiselect value for a templated affix option. Encodes the
 * `(sourceType, generationType, template)` triple so the same template under
 * different sources stays distinguishable in the picker (e.g. `normal` vs
 * `essence` ColdDamage on Sceptres). The string is opaque — callers should
 * parse via {@link parseAffixOptionValue} rather than splitting manually.
 */
export function affixOptionValue(option: GearAffixOption): string {
  return `${option.sourceType}|${option.generationType}|${option.template}`;
}

/**
 * Inverse of {@link affixOptionValue}: pull the `(sourceType, generationType,
 * template)` triple back out of an opaque multiselect value. Returns `null`
 * for legacy chip values (those use a different `legacy:` prefix).
 */
export function parseAffixOptionValue(
  value: string,
): { sourceType: ModifierSourceType; generationType: string; template: string } | null {
  if (!value || value.startsWith("legacy:")) {
    return null;
  }
  const firstPipe = value.indexOf("|");
  if (firstPipe <= 0) {
    return null;
  }
  const secondPipe = value.indexOf("|", firstPipe + 1);
  if (secondPipe <= firstPipe) {
    return null;
  }
  const sourceType = value.slice(0, firstPipe) as ModifierSourceType;
  if (!BD_MANAGER_MODIFIER_SOURCES.includes(sourceType)) {
    return null;
  }
  const generationType = value.slice(firstPipe + 1, secondPipe);
  const template = value.slice(secondPipe + 1);
  return { sourceType, generationType, template };
}

export interface AffixPickerOption {
  /** Opaque unique multiselect value (see {@link affixOptionValue}). */
  value: string;
  /** Human-readable label e.g. `[基礎 後綴] [力, 力敏, 力智] +# 力量`. */
  label: string;
  /** Underlying catalog option (kept so callers can read modFamily / template). */
  option: GearAffixOption;
}

/**
 * Resolve a saved affix against the current locale's picker rows.
 *
 * Prefers an exact `(sourceType, generationType, template)` hit. When the
 * stored `template` was produced under another locale (e.g. English conversion
 * + zh-TW catalog UI), falls back to a unique `(modFamily, generationType,
 * sourceType)` match so the chip and confirm banner keep working.
 */
/** Mirrors Rust `normalize_match_text` / `affix_template_compact_key` (loosely). */
export function affixTemplateCompactKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "");
}

function affixTemplateOverlapScore(left: string, right: string): number {
  const a = affixTemplateCompactKey(left);
  const b = affixTemplateCompactKey(right);
  if (a.length < 4 || b.length < 4) {
    return 0;
  }
  if (a.includes(b) || b.includes(a)) {
    return Math.min(a.length, b.length);
  }
  return 0;
}

function semanticCompactTokens(text: string): string[] {
  const compact = affixTemplateCompactKey(text);
  const tokens = new Set<string>([compact]);
  const lower = text.toLowerCase();
  if (compact.includes("projectile") || lower.includes("projectile")) {
    tokens.add("projectile");
    tokens.add("投射物");
  }
  if (compact.includes("attack") || lower.includes("attack")) {
    tokens.add("attack");
    tokens.add("攻擊");
    tokens.add("攻击");
  }
  return [...tokens];
}

function scoreAffixHintAgainstOption(
  hint: string,
  option: GearAffixOption,
): number {
  const trimmed = hint.trim();
  if (!trimmed) {
    return 0;
  }
  let best = Math.max(
    affixTemplateOverlapScore(trimmed, option.template),
    affixTemplateOverlapScore(trimmed, option.label),
    affixTemplateOverlapScore(trimmed, option.modFamily),
  );
  for (const hintToken of semanticCompactTokens(trimmed)) {
    for (const target of [option.template, option.label, option.modFamily]) {
      for (const targetToken of semanticCompactTokens(target)) {
        if (hintToken.length < 4 || targetToken.length < 4) {
          continue;
        }
        if (
          targetToken.includes(hintToken) ||
          hintToken.includes(targetToken)
        ) {
          best = Math.max(
            best,
            Math.min(hintToken.length, targetToken.length),
          );
        }
      }
    }
  }
  return best;
}

function disambiguateAffixPickerOptions(
  affix: BuildGearAffix,
  candidates: AffixPickerOption[],
): AffixPickerOption | null {
  const hints = [affix.template, affix.draftSourceLabel].filter(
    (value): value is string => Boolean(value?.trim()),
  );
  if (hints.length === 0 || candidates.length === 0) {
    return null;
  }
  let best: { row: AffixPickerOption; score: number } | null = null;
  for (const row of candidates) {
    const score = Math.max(
      ...hints.map((hint) => scoreAffixHintAgainstOption(hint, row.option)),
    );
    if (score === 0) {
      continue;
    }
    if (!best || score > best.score) {
      best = { row, score };
    } else if (score === best.score) {
      return null;
    }
  }
  return best?.row ?? null;
}

export function resolveAffixPickerOption(
  affix: BuildGearAffix,
  pickerOptions: AffixPickerOption[],
): AffixPickerOption | null {
  const effectiveSource = affix.sourceType ?? "normal";
  if (affix.template) {
    const exact = pickerOptions.find(
      (row) =>
        row.option.template === affix.template &&
        row.option.sourceType === effectiveSource &&
        row.option.generationType === affix.generationType,
    );
    if (exact) {
      return exact;
    }
  }
  const identityMatches = pickerOptions.filter(
    (row) =>
      row.option.modFamily === affix.modFamily &&
      row.option.generationType === affix.generationType &&
      row.option.sourceType === effectiveSource,
  );
  if (identityMatches.length === 1) {
    return identityMatches[0];
  }
  if (identityMatches.length > 1) {
    return disambiguateAffixPickerOptions(affix, identityMatches);
  }
  return null;
}

/**
 * Stable English `attribute_code` values that the Rust catalog emits on
 * `GearAffixOption.attributeCodes`. Mirrors `attribute_code_rank` in
 * `src-tauri/src/storage/catalog/sqlite/modifier_query.rs`.
 */
const KNOWN_ATTRIBUTE_CODES = new Set([
  "str",
  "dex",
  "int",
  "str_dex",
  "str_int",
  "dex_int",
  "str_dex_int",
]);

/**
 * Build the optional `[力, 力敏, 力智]` attribute tag shown in the picker
 * label between the source-gen prefix and the template. Returns `""` for
 * universal affixes (empty `attributeCodes`) so callers can splice the result
 * unconditionally — `"" + " " + template` is just `template`.
 *
 * Each code is translated via `gear.attributeCode.<code>`; unknown future
 * codes pass through verbatim so a stale renderer never silently drops them.
 */
function formatAttributeTag(
  attributeCodes: readonly string[],
  t: TFunction,
): string {
  if (!attributeCodes || attributeCodes.length === 0) {
    return "";
  }
  const labels = attributeCodes.map((code) => {
    if (!KNOWN_ATTRIBUTE_CODES.has(code)) {
      return code;
    }
    return t(`gear.attributeCode.${code}`, code);
  });
  return `[${labels.join(", ")}]`;
}

/**
 * Produce the flat, sorted list of picker rows for a single category — one
 * entry per templated affix option, with a localized `[source gen]` label
 * prefix so the user can see which of the 6 BD-visible source-gen groups it
 * belongs to. Sort order: `BD_MANAGER_MODIFIER_SOURCES` × `prefix→suffix` ×
 * template-asc. Options whose `(sourceType, generationType)` is not BD-visible
 * are filtered out (matches the Rust-side filter for `desecrated`).
 */
export function flatAffixPickerOptions(
  options: GearAffixOption[],
  t: TFunction,
): AffixPickerOption[] {
  const rows: AffixPickerOption[] = [];
  for (const option of options) {
    if (!BD_MANAGER_MODIFIER_SOURCES.includes(option.sourceType)) {
      continue;
    }
    if (
      option.generationType !== "prefix" &&
      option.generationType !== "suffix"
    ) {
      continue;
    }
    const i18nKey = affixSubTabI18nKey(
      option.sourceType,
      option.generationType as AffixGenerationType,
    );
    const tabLabel = t(`gear.affixSubTab.${i18nKey}`);
    const attributeTag = formatAttributeTag(option.attributeCodes ?? [], t);
    // Splice attribute tag (when present) between the source-gen prefix and
    // the templated mod text so partial-coverage affixes read as
    // `[基礎 後綴] [力, 力敏, 力智] +# 力量` while universal ones stay
    // `[基礎 後綴] +# 生命`.
    const label = attributeTag
      ? `[${tabLabel}] ${attributeTag} ${option.label}`
      : `[${tabLabel}] ${option.label}`;
    rows.push({
      value: affixOptionValue(option),
      label,
      option,
    });
  }
  rows.sort((left, right) => {
    const leftSource = BD_MANAGER_MODIFIER_SOURCES.indexOf(
      left.option.sourceType,
    );
    const rightSource = BD_MANAGER_MODIFIER_SOURCES.indexOf(
      right.option.sourceType,
    );
    if (leftSource !== rightSource) {
      return leftSource - rightSource;
    }
    const leftGen = AFFIX_GENERATION_TYPES.indexOf(
      left.option.generationType as AffixGenerationType,
    );
    const rightGen = AFFIX_GENERATION_TYPES.indexOf(
      right.option.generationType as AffixGenerationType,
    );
    if (leftGen !== rightGen) {
      return leftGen - rightGen;
    }
    return left.option.label.localeCompare(right.option.label);
  });
  return rows;
}

/**
 * Indexed view of `GearCatalogSummary` for BD Manager.
 *
 * Lookups are slug-first so a user's chosen "label" (category) survives empty
 * `baseRefs` and locale switches. `categoryByName` is kept only as a legacy
 * fallback for older gear plans that have no `categorySlug` and no resolvable
 * `baseRefs`.
 */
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

export function slotLabelOptions(
  slotOptions: GearSlotOption[],
  slot: string,
): GearSlotOption[] {
  return slotOptions.filter((option) => option.slot === slot);
}

export function findSlotOptionBySlug(
  slotOptions: GearSlotOption[],
  slot: string,
  categorySlug: string,
): GearSlotOption | undefined {
  return slotOptions.find(
    (option) => option.slot === slot && option.categorySlug === categorySlug,
  );
}

export function affixOptionsForCategorySlug(
  categoryBySlug: Map<string, GearCategoryCatalog>,
  categorySlug: string,
): GearAffixOption[] {
  return categoryBySlug.get(categorySlug)?.affixOptions ?? [];
}

export function baseEntriesForCategorySlug(
  categoryBySlug: Map<string, GearCategoryCatalog>,
  categorySlug: string,
): GearBaseEntry[] {
  return categoryBySlug.get(categorySlug)?.bases ?? [];
}

/** Legacy: prior code looked up affixes by localized category name. */
export function affixOptionsForCategory(
  categoryByName: Map<string, GearCategoryCatalog>,
  category: string,
): GearAffixOption[] {
  return categoryByName.get(category)?.affixOptions ?? [];
}

export function uniqueGearSlots(slotOptions: GearSlotOption[]): string[] {
  return [...new Set(slotOptions.map((option) => option.slot))];
}

/**
 * Derive the display label / group / category / categorySlug for a 1.0 gear
 * plan. Priority (each level is a fallback for the previous one being absent):
 *
 * 1. `plan.categorySlug` resolves in the catalog → authoritative match.
 * 2. First resolvable `baseRef` slug → use its category.
 * 3. First `slotOptions` entry whose `slot` matches `plan.slot` → keeps the
 *    dropdown showing a valid selection for freshly-added empty plans.
 */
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
  if (
    missingRefs.length > 0 &&
    !plan.baseRefs.some((slug) => index.baseBySlug.has(slug))
  ) {
    return `${slotName} ⚠`;
  }
  return slotName;
}

export function gearPlanHasContent(plan: BuildGearPlan): boolean {
  return plan.affixes.length > 0;
}
