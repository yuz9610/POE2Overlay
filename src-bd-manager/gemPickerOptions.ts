import type { GemIndex } from "../src/utils/gemIndex";
import {
  formatGemLabel,
  isSupportGem,
  slugToFallbackLabel,
} from "../src/utils/gemIndex";
import type { BuildSkillLinkEntry } from "../src/types";
import type { TFunction } from "i18next";
import { partsFromEntry } from "./skillLinkUtils";

export type GemPickerKind = "skill" | "support" | "lineage" | "spirit";

export interface GemPickerOption {
  /** Catalog slug (poe2db page slug), e.g. `Lightning_Arrow`. */
  slug: string;
  displayName: string;
  kind: GemPickerKind;
}

function kindFromGemClass(gemClass: string | undefined): GemPickerKind {
  if (gemClass === "spirit_gem_skill") {
    return "spirit";
  }
  if (gemClass === "lineage_support_gem_skill") {
    return "lineage";
  }
  if (gemClass === "support_gem_skill") {
    return "support";
  }
  return "skill";
}

const KIND_LABEL_KEYS: Record<GemPickerKind, string> = {
  skill: "skills.kindSkill",
  support: "skills.kindSupport",
  lineage: "skills.kindLineage",
  spirit: "skills.kindSpirit",
};

const KIND_LABELS_DEFAULT: Record<GemPickerKind, string> = {
  skill: "主動技能",
  support: "輔助寶石",
  lineage: "傳承輔助",
  spirit: "精魂技能",
};

export function buildGemPickerOptions(index: GemIndex): GemPickerOption[] {
  return index
    .allGems()
    .filter((gem) => gem.slug)
    .map((gem) => {
      const kind = kindFromGemClass(gem.gem_class);
      const displayName = formatGemLabel(gem.name, gem.cut_level);
      return {
        slug: gem.slug,
        displayName,
        kind,
      };
    })
    .sort((left, right) => {
      const kindOrder =
        left.kind.localeCompare(right.kind) ||
        left.displayName.localeCompare(right.displayName, "zh-Hant");
      return kindOrder;
    });
}

export function gemKindLabel(kind: GemPickerKind, t?: TFunction): string {
  if (t) {
    return t(KIND_LABEL_KEYS[kind], KIND_LABELS_DEFAULT[kind]);
  }
  return KIND_LABELS_DEFAULT[kind];
}

export function groupedGemOptions(options: GemPickerOption[], t?: TFunction) {
  const groups = new Map<GemPickerKind, GemPickerOption[]>();
  for (const option of options) {
    const list = groups.get(option.kind) ?? [];
    list.push(option);
    groups.set(option.kind, list);
  }
  return [...groups.entries()].map(([kind, items]) => ({
    kind,
    label: gemKindLabel(kind, t),
    items,
  }));
}

export function gemDisplayForSlug(
  index: GemIndex | null,
  slug: string,
): string {
  if (!index) {
    return slugToFallbackLabel(slug);
  }
  const gem = index.lookupBySlug(slug);
  if (!gem) {
    return slugToFallbackLabel(slug);
  }
  return formatGemLabel(gem.name, gem.cut_level);
}

export function skillLinkSummaryLabel(
  index: GemIndex | null,
  entry: BuildSkillLinkEntry,
  t?: TFunction,
): string {
  const parts = partsFromEntry(entry);
  if (parts.length === 0) {
    return t ? t("skills.chainPlaceholder") : "新連結";
  }
  const skillName = gemDisplayForSlug(index, parts[0]);
  return t
    ? t("skills.chainSummary", { name: skillName, count: parts.length })
    : `${skillName} - ${parts.length}連`;
}

export const FIRST_LINK_GEM_KINDS: readonly GemPickerKind[] = ["skill", "spirit"];

export function gemPickerKindForSlug(
  index: GemIndex | null,
  slug: string,
): GemPickerKind | null {
  if (!index) {
    return null;
  }
  const gem = index.lookupBySlug(slug);
  if (!gem) {
    return null;
  }
  return kindFromGemClass(gem.gem_class);
}

export function isValidFirstLinkGem(
  index: GemIndex | null,
  slug: string,
): boolean {
  const kind = gemPickerKindForSlug(index, slug);
  return kind === "skill" || kind === "spirit";
}

export function isSupportSlug(
  index: GemIndex | null,
  slug: string,
): boolean {
  if (!index) {
    return false;
  }
  return isSupportGem(index.lookupBySlug(slug));
}
