import type { BuildGearAffix, GearAffixOption } from "../../types";
import { PSEUDO_AFFIX_MOD_FAMILY } from "./constants";

const PSEUDO_TEMPLATE_PREFIX = "pseudo:";

/** Mirrors Rust `affix_template_compact_key` / BD Manager picker matching. */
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

function scoreAffixHintAgainstOption(hint: string, option: GearAffixOption): number {
  const trimmed = hint.trim();
  if (!trimmed) {
    return 0;
  }
  return Math.max(
    affixTemplateOverlapScore(trimmed, option.template),
    affixTemplateOverlapScore(trimmed, option.label),
    affixTemplateOverlapScore(trimmed, option.modFamily),
  );
}

function disambiguateAffixOptions(
  affix: BuildGearAffix,
  candidates: GearAffixOption[],
): GearAffixOption | undefined {
  const hints = [affix.template, affix.draftSourceLabel].filter(
    (value): value is string => Boolean(value?.trim()),
  );
  if (!hints.length || !candidates.length) {
    return undefined;
  }
  let best: { option: GearAffixOption; score: number } | undefined;
  for (const option of candidates) {
    const score = Math.max(
      ...hints.map((hint) => scoreAffixHintAgainstOption(hint, option)),
    );
    if (score === 0) {
      continue;
    }
    if (!best || score > best.score) {
      best = { option, score };
    } else if (score === best.score) {
      return undefined;
    }
  }
  return best?.option;
}

/**
 * Resolve a saved affix to the current locale's catalog option.
 * Handles cross-locale `template` strings (e.g. English JSON + zh-TW catalog).
 */
export function resolveAffixCatalogOption(
  affix: BuildGearAffix,
  options: GearAffixOption[],
): GearAffixOption | undefined {
  const effectiveSource = affix.sourceType ?? "normal";
  if (affix.template) {
    const exact = options.find(
      (option) =>
        option.template === affix.template &&
        option.sourceType === effectiveSource &&
        option.generationType === affix.generationType,
    );
    if (exact) {
      return exact;
    }
  }
  if (
    affix.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
    affix.pseudoAffix?.trim()
  ) {
    const pseudoTemplate = `${PSEUDO_TEMPLATE_PREFIX}${affix.pseudoAffix.trim()}`;
    const pseudoMatch = options.find(
      (option) =>
        option.modFamily === PSEUDO_AFFIX_MOD_FAMILY &&
        option.template === pseudoTemplate &&
        option.generationType === affix.generationType,
    );
    if (pseudoMatch) {
      return pseudoMatch;
    }
  }
  const identityMatches = options.filter(
    (option) =>
      option.modFamily === affix.modFamily &&
      option.generationType === affix.generationType &&
      option.sourceType === effectiveSource,
  );
  if (identityMatches.length === 1) {
    return identityMatches[0];
  }
  if (identityMatches.length > 1) {
    return disambiguateAffixOptions(affix, identityMatches);
  }
  return undefined;
}
