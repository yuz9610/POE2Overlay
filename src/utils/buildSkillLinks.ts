import type { BuildSkillLink, BuildSkillLinkEntry, BuildWeaponSet } from "../types";

export type { BuildSkillLink, BuildSkillLinkEntry, BuildWeaponSet };

export function normalizeSkillLink(entry: BuildSkillLinkEntry): BuildSkillLink {
  return {
    gemRefs: entry.gemRefs ?? [],
    weaponSet: entry.weaponSet,
  };
}

export function skillLinkGemRefs(entry: BuildSkillLinkEntry): string[] {
  return entry.gemRefs ?? [];
}

export function skillLinksGemRefs(entries: BuildSkillLinkEntry[]): string[][] {
  return entries.map(skillLinkGemRefs);
}

export function weaponSetLabel(weaponSet?: BuildWeaponSet): string | undefined {
  if (weaponSet === "set1") {
    return "S1";
  }
  if (weaponSet === "set2") {
    return "S2";
  }
  return undefined;
}
