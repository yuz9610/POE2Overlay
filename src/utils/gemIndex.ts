import { loadGemData } from "../api/tauri";
import type { BuildSkillLinkEntry } from "../types";
import { skillLinkText } from "./buildSkillLinks";

export interface GemLevelRequirement {
  gem_level: number;
  required_level: number;
  required_strength: number;
  required_dexterity: number;
  required_intelligence: number;
}

export interface GemRecord {
  slug: string;
  name: string;
  cut_level: number | null;
  gem_class?: string;
  support_required_strength?: number;
  support_required_dexterity?: number;
  support_required_intelligence?: number;
  reservation_spirit?: number;
  extra_reservation_spirit?: number;
  level_requirements?: GemLevelRequirement[];
}

export interface GemData {
  skillGems: GemRecord[];
  supportGems: GemRecord[];
  lineageSupportGems: GemRecord[];
  spiritGems: GemRecord[];
}

export interface SupportAttributeTotals {
  strength: number;
  dexterity: number;
  intelligence: number;
}

export interface SpiritReservationTotals {
  reservationSpirit: number;
  extraReservationSpirit: number;
}

export type SupportAttributeKind = keyof SupportAttributeTotals;

function normalizeLevelRequirements(
  raw: GemLevelRequirement[] | undefined,
): GemLevelRequirement[] | undefined {
  if (!Array.isArray(raw) || !raw.length) {
    return undefined;
  }

  const normalized = raw
    .map((entry) => ({
      gem_level: numberOrZero(entry.gem_level),
      required_level: numberOrZero(entry.required_level),
      required_strength: numberOrZero(entry.required_strength),
      required_dexterity: numberOrZero(entry.required_dexterity),
      required_intelligence: numberOrZero(entry.required_intelligence),
    }))
    .filter((entry) => entry.gem_level > 0);

  return normalized.length ? normalized : undefined;
}

function normalizeGemRecord(raw: GemRecord): GemRecord {
  return {
    slug: raw.slug,
    name: raw.name,
    cut_level:
      typeof raw.cut_level === "number" && Number.isFinite(raw.cut_level)
        ? raw.cut_level
        : null,
    gem_class: raw.gem_class,
    support_required_strength: numberOrZero(raw.support_required_strength),
    support_required_dexterity: numberOrZero(raw.support_required_dexterity),
    support_required_intelligence: numberOrZero(raw.support_required_intelligence),
    reservation_spirit: numberOrZero(raw.reservation_spirit),
    extra_reservation_spirit: numberOrZero(raw.extra_reservation_spirit),
    level_requirements: normalizeLevelRequirements(raw.level_requirements),
  };
}

function numberOrZero(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function englishNameToSlug(name: string) {
  return name.trim().replace(/ /g, "_");
}

export function parseSkillLinkParts(link: string) {
  return link
    .split(" - ")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isSupportGem(gem: GemRecord | undefined) {
  if (!gem?.gem_class) {
    return false;
  }
  return (
    gem.gem_class === "support_gem_skill" ||
    gem.gem_class === "lineage_support_gem_skill"
  );
}

export function formatGemLabel(displayName: string, level: number | null) {
  return level === null ? displayName : `${displayName}(${level})`;
}

export interface SkillLinkPartDisplay {
  label: string;
  emphasize: boolean;
  supportAttribute?: SupportAttributeKind;
}

function supportAttributeKind(gem: GemRecord | undefined): SupportAttributeKind | undefined {
  if (!isSupportGem(gem)) {
    return undefined;
  }

  const requirements: Array<[SupportAttributeKind, number]> = [
    ["strength", gem?.support_required_strength ?? 0],
    ["dexterity", gem?.support_required_dexterity ?? 0],
    ["intelligence", gem?.support_required_intelligence ?? 0],
  ];
  return requirements
    .filter(([, value]) => value > 0)
    .sort(([, left], [, right]) => right - left)[0]?.[0];
}

export function isMainSkillName(
  englishName: string,
  mainSkills: string[] | undefined,
) {
  if (!mainSkills?.length) {
    return false;
  }
  const slug = englishNameToSlug(englishName);
  return mainSkills.some((skill) => englishNameToSlug(skill) === slug);
}

export class GemIndex {
  private readonly bySlug = new Map<string, GemRecord>();
  private readonly spiritSlugs = new Set<string>();

  constructor(data: GemData) {
    const pools = [
      data.skillGems,
      data.supportGems,
      data.lineageSupportGems,
      data.spiritGems,
    ];
    for (const raw of data.spiritGems) {
      const gem = normalizeGemRecord(raw);
      if (gem.slug) {
        this.spiritSlugs.add(gem.slug);
      }
    }
    for (const pool of pools) {
      for (const raw of pool) {
        const gem = normalizeGemRecord(raw);
        if (!gem.slug) {
          continue;
        }
        this.bySlug.set(gem.slug, gem);
      }
    }
  }

  isSpiritSkillLink(link: string) {
    const mainSkill = parseSkillLinkParts(link)[0];
    if (!mainSkill) {
      return false;
    }
    const slug = englishNameToSlug(mainSkill);
    if (this.spiritSlugs.has(slug)) {
      return true;
    }
    return this.bySlug.get(slug)?.gem_class === "spirit_gem_skill";
  }

  lookupByEnglishName(name: string): GemRecord | undefined {
    const slug = englishNameToSlug(name);
    return this.bySlug.get(slug);
  }

  allGems(): GemRecord[] {
    return [...this.bySlug.values()];
  }

  getDisplayName(englishName: string) {
    return this.lookupByEnglishName(englishName)?.name ?? englishName;
  }

  getCutLevel(englishName: string) {
    return this.lookupByEnglishName(englishName)?.cut_level ?? null;
  }

  parseSkillLinkDisplay(link: string, mainSkills?: string[]): SkillLinkPartDisplay[] {
    const parts = parseSkillLinkParts(link);
    if (!parts.length) {
      return [{ label: link, emphasize: false }];
    }

    return parts.map((part) => {
      const gem = this.lookupByEnglishName(part);
      return {
        label: formatGemLabel(gem?.name ?? part, gem?.cut_level ?? null),
        emphasize: isMainSkillName(part, mainSkills),
        supportAttribute: supportAttributeKind(gem),
      };
    });
  }

  sumSupportAttributes(skillLinks: BuildSkillLinkEntry[]): SupportAttributeTotals {
    const totals: SupportAttributeTotals = {
      strength: 0,
      dexterity: 0,
      intelligence: 0,
    };

    for (const entry of skillLinks) {
      const link = skillLinkText(entry);
      const parts = parseSkillLinkParts(link);
      for (let index = 1; index < parts.length; index += 1) {
        const gem = this.lookupByEnglishName(parts[index]);
        if (!isSupportGem(gem)) {
          continue;
        }
        totals.strength += gem?.support_required_strength ?? 0;
        totals.dexterity += gem?.support_required_dexterity ?? 0;
        totals.intelligence += gem?.support_required_intelligence ?? 0;
      }
    }

    return totals;
  }

  sumSpiritReservation(skillLinks: BuildSkillLinkEntry[]): SpiritReservationTotals {
    const totals: SpiritReservationTotals = {
      reservationSpirit: 0,
      extraReservationSpirit: 0,
    };

    for (const entry of skillLinks) {
      const link = skillLinkText(entry);
      const parts = parseSkillLinkParts(link);
      const mainName = parts[0];
      if (mainName && this.isSpiritSkillLink(link)) {
        const gem = this.lookupByEnglishName(mainName);
        totals.reservationSpirit += gem?.reservation_spirit ?? 0;
      }

      for (let index = 1; index < parts.length; index += 1) {
        const gem = this.lookupByEnglishName(parts[index]);
        if (!isSupportGem(gem)) {
          continue;
        }
        totals.extraReservationSpirit += gem?.extra_reservation_spirit ?? 0;
      }
    }

    return totals;
  }
}

let cachedIndex: GemIndex | null = null;

export async function loadGemIndex() {
  if (cachedIndex) {
    return cachedIndex;
  }

  try {
    const data = await loadGemData();
    cachedIndex = new GemIndex(data);
    return cachedIndex;
  } catch (error) {
    clearGemIndexCache();
    throw error;
  }
}

export function clearGemIndexCache() {
  cachedIndex = null;
}

export function formatSupportAttributeTotals(totals: SupportAttributeTotals) {
  const parts: string[] = [];
  if (totals.strength > 0) {
    parts.push(`+${totals.strength} 力量`);
  }
  if (totals.dexterity > 0) {
    parts.push(`+${totals.dexterity} 敏捷`);
  }
  if (totals.intelligence > 0) {
    parts.push(`+${totals.intelligence} 智慧`);
  }
  return parts.join(" . ");
}
