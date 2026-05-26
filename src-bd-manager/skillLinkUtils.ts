import type { BuildSkillLinkEntry, BuildWeaponSet } from "../src/types";
import { normalizeSkillLink, skillLinkGemRefs } from "../src/utils/buildSkillLinks";
import type { TFunction } from "i18next";
import type { WeaponSetChoice } from "./characterOptions";
import { WEAPON_SET_OPTIONS } from "./characterOptions";

export const MAX_SKILL_LINK_GEMS = 6;

export function weaponSetFromEntry(entry: BuildSkillLinkEntry): WeaponSetChoice {
  const { weaponSet } = normalizeSkillLink(entry);
  if (weaponSet === "set2") {
    return "set2";
  }
  if (weaponSet === "set1") {
    return "set1";
  }
  return "none";
}

export function weaponSetLabel(choice: WeaponSetChoice, t?: TFunction): string {
  const fallback =
    WEAPON_SET_OPTIONS.find((option) => option.value === choice)?.label ?? choice;
  return t ? t(`characterOptions.weaponSet.${choice}`, fallback) : fallback;
}

export function applyWeaponSet(
  entry: BuildSkillLinkEntry,
  choice: WeaponSetChoice,
): BuildSkillLinkEntry {
  const gemRefs = skillLinkGemRefs(entry);
  if (choice === "none") {
    return { gemRefs };
  }
  return { gemRefs, weaponSet: choice as BuildWeaponSet };
}

export function partsFromEntry(entry: BuildSkillLinkEntry): string[] {
  return skillLinkGemRefs(entry);
}

export function entryFromParts(
  parts: string[],
  weaponSet: BuildWeaponSet | undefined,
): BuildSkillLinkEntry {
  const gemRefs = parts.filter((slug) => slug.trim().length > 0);
  if (weaponSet) {
    return { gemRefs, weaponSet };
  }
  return { gemRefs };
}

export function toggleMainSkillRef(
  mainSkillRefs: string[],
  slug: string,
  upgrade: boolean,
): string[] {
  if (!slug) {
    return mainSkillRefs;
  }
  if (upgrade) {
    if (mainSkillRefs.includes(slug)) {
      return mainSkillRefs;
    }
    return [...mainSkillRefs, slug];
  }
  return mainSkillRefs.filter((ref) => ref !== slug);
}
