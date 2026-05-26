import type { BuildSkillLinkEntry, BuildWeaponSet } from "../src/types";
import { normalizeSkillLink, skillLinkText } from "../src/utils/buildSkillLinks";
import { parseSkillLinkParts } from "../src/utils/gemIndex";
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
  const normalized = normalizeSkillLink(entry);
  if (choice === "none") {
    return normalized.link;
  }
  return {
    link: normalized.link,
    weaponSet: choice as BuildWeaponSet,
  };
}

export function partsFromEntry(entry: BuildSkillLinkEntry): string[] {
  return parseSkillLinkParts(skillLinkText(entry));
}

export function entryFromParts(
  parts: string[],
  weaponSet: BuildWeaponSet | undefined,
): BuildSkillLinkEntry {
  const link = parts.join(" - ");
  if (!link) {
    return "";
  }
  if (weaponSet) {
    return { link, weaponSet };
  }
  return link;
}

export function toggleMainSkill(
  mainSkills: string[],
  englishName: string,
  upgrade: boolean,
): string[] {
  if (!englishName) {
    return mainSkills;
  }
  if (upgrade) {
    if (mainSkills.includes(englishName)) {
      return mainSkills;
    }
    return [...mainSkills, englishName];
  }
  return mainSkills.filter((skill) => skill !== englishName);
}
