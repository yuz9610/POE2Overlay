export type BuildWeaponSet = "set1" | "set2";

export interface BuildSkillLink {
  link: string;
  weaponSet?: BuildWeaponSet;
}

export type BuildSkillLinkEntry = string | BuildSkillLink;

export function normalizeSkillLink(entry: BuildSkillLinkEntry): BuildSkillLink {
  if (typeof entry === "string") {
    return { link: entry };
  }
  return {
    link: entry.link,
    weaponSet: entry.weaponSet,
  };
}

export function skillLinkText(entry: BuildSkillLinkEntry): string {
  return normalizeSkillLink(entry).link;
}

export function skillLinksText(entries: BuildSkillLinkEntry[]): string[] {
  return entries.map(skillLinkText);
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
