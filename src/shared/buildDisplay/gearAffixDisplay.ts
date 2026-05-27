import type { TFunction } from "i18next";
import type {
  BuildGearAffix,
  BuildGearPlan,
  GearAffixOption,
} from "../../types";
import {
  BUILD_DISPLAY_MODIFIER_SOURCES,
  modifierSourceI18nKey,
  PSEUDO_AFFIX_MOD_FAMILY,
} from "./constants";
import { resolveAffixCatalogOption } from "./affixCatalogMatch";

export function isPseudoGearAffix(affix: BuildGearAffix): boolean {
  return (
    affix.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
    Boolean(affix.pseudoAffix?.trim())
  );
}

export function pseudoAffixKindLabel(kind: string, t: TFunction): string {
  return t(`buildDisplay:pseudoAffixKind.${kind}`, kind);
}

export function findAffixCatalogMatch(
  affix: BuildGearAffix,
  options: GearAffixOption[],
): GearAffixOption | undefined {
  return resolveAffixCatalogOption(affix, options);
}

function fallbackAffixLabel(modFamily: string, t: TFunction): string {
  return t(`buildDisplay:affixLabel.${modFamily}`, modFamily);
}

function affixSourceBadge(affix: BuildGearAffix, t: TFunction): string | null {
  if (!affix.sourceType) {
    return null;
  }
  const key = modifierSourceI18nKey(affix.sourceType);
  return t(`buildDisplay:modifierSource.${key}`, affix.sourceType);
}

/** Remove leading `[…]` segments (source tab, attribute tag, PSEUDO chip, etc.). */
export function stripLeadingBracketPrefixes(label: string): string {
  let result = label.trim();
  while (/^\[[^\]]+\]\s*/.test(result)) {
    result = result.replace(/^\[[^\]]+\]\s*/, "");
  }
  return result.trim();
}

/**
 * Human-readable affix label aligned with BD Manager gear plan summary.
 */
export function formatGearAffixLabel(
  affix: BuildGearAffix,
  t: TFunction,
  catalogOptions?: GearAffixOption[],
): string {
  if (isPseudoGearAffix(affix)) {
    const label = affix.pseudoAffix
      ? pseudoAffixKindLabel(affix.pseudoAffix, t)
      : affix.draftSourceLabel?.trim() || affix.modFamily;
    return t("buildDisplay:pseudoAffixChip", { label });
  }

  const matched = catalogOptions
    ? resolveAffixCatalogOption(affix, catalogOptions)
    : undefined;
  const baseLabel =
    matched?.label ??
    affix.draftSourceLabel?.trim() ??
    fallbackAffixLabel(affix.modFamily, t);
  const badge = affixSourceBadge(affix, t);
  return badge ? `[${badge}] ${baseLabel}` : baseLabel;
}

/**
 * Overlay equipment card label: no source badge / pseudo chip; strip leading `[…]`.
 */
export function formatGearAffixOverlayLabel(
  affix: BuildGearAffix,
  t: TFunction,
  catalogOptions?: GearAffixOption[],
): string {
  if (isPseudoGearAffix(affix)) {
    const label = affix.pseudoAffix
      ? pseudoAffixKindLabel(affix.pseudoAffix, t)
      : affix.draftSourceLabel?.trim() || affix.modFamily;
    return stripLeadingBracketPrefixes(label);
  }

  const matched = catalogOptions
    ? resolveAffixCatalogOption(affix, catalogOptions)
    : undefined;
  const localizedFamily = fallbackAffixLabel(affix.modFamily, t);
  const familyLabel =
    localizedFamily !== affix.modFamily ? localizedFamily : undefined;
  const baseLabel =
    matched?.label ??
    familyLabel ??
    affix.draftSourceLabel?.trim() ??
    affix.modFamily;
  return stripLeadingBracketPrefixes(baseLabel);
}

/** Overlay upgrade-by-affix title: localized label plus optional `P1` / `S3` tier. */
export function formatGearUpgradeByAffixTitle(
  affix: BuildGearAffix,
  t: TFunction,
  catalogOptions: GearAffixOption[] | undefined,
  tierLabel: string | null | undefined,
): string {
  const label = formatGearAffixOverlayLabel(affix, t, catalogOptions);
  if (!tierLabel?.trim()) {
    return label;
  }
  return `${label} ${tierLabel.trim()}`;
}

export function sortGearAffixesForDisplay(
  affixes: BuildGearAffix[],
): BuildGearAffix[] {
  return [...affixes].sort((left, right) => {
    const leftRank = left.sourceType
      ? BUILD_DISPLAY_MODIFIER_SOURCES.indexOf(left.sourceType)
      : -1;
    const rightRank = right.sourceType
      ? BUILD_DISPLAY_MODIFIER_SOURCES.indexOf(right.sourceType)
      : -1;
    return leftRank - rightRank;
  });
}

export function formatGearAffixSummary(
  plan: BuildGearPlan,
  t: TFunction,
  catalogOptions: GearAffixOption[] | undefined,
): string {
  return sortGearAffixesForDisplay(plan.affixes)
    .map((affix) => formatGearAffixLabel(affix, t, catalogOptions))
    .join("，");
}
