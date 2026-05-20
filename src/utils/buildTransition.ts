import type { BuildStage } from "../types";
import type { GemReminderConfig } from "../reminders/types";
import type { GemIndex, SpiritReservationTotals, SupportAttributeTotals } from "./gemIndex";
import { formatGemLabel, isMainSkillName, parseSkillLinkParts } from "./gemIndex";
import { skillLinkText } from "./buildSkillLinks";
import {
  formatSpiritReservationDelta,
  formatSpiritReservationSuffix,
} from "./buildDisplay";
import { maxSkillGemLevelAtCharacterLevel } from "./skillGemLevel";

export interface TransitionGemLine {
  level: number;
  count: number;
  parts: TransitionGemPart[];
}

export interface TransitionGemPart {
  label: string;
  count: number;
  emphasize?: boolean;
  spirit?: boolean;
  supportAttribute?: "strength" | "dexterity" | "intelligence";
}

export interface TransitionSummary {
  toStageLabel: string;
  attributes:
    | {
        from: string;
        to: string;
        delta: string;
      }
    | undefined;
  supports: TransitionGemLine[];
  skills: TransitionGemLine[];
  spirits: TransitionGemLine[];
}

function formatSpiritTotals(spirit: SpiritReservationTotals) {
  return formatSpiritReservationSuffix(
    spirit.reservationSpirit,
    spirit.extraReservationSpirit,
  );
}

function formatAttributeTotals(
  totals: SupportAttributeTotals,
  spirit: SpiritReservationTotals,
) {
  return `${totals.strength}-${totals.dexterity}-${totals.intelligence}${formatSpiritTotals(spirit)}`;
}

function formatAttributeDelta(
  from: SupportAttributeTotals,
  to: SupportAttributeTotals,
  fromSpirit: SpiritReservationTotals,
  toSpirit: SpiritReservationTotals,
) {
  const ds = to.strength - from.strength;
  const dd = to.dexterity - from.dexterity;
  const di = to.intelligence - from.intelligence;
  const sign = (value: number) => (value >= 0 ? `+${value}` : String(value));
  const base = `${sign(ds)} / ${sign(dd)} / ${sign(di)}`;
  const hasSpirit =
    fromSpirit.reservationSpirit > 0 ||
    fromSpirit.extraReservationSpirit > 0 ||
    toSpirit.reservationSpirit > 0 ||
    toSpirit.extraReservationSpirit > 0;
  if (!hasSpirit) {
    return base;
  }
  const dr = toSpirit.reservationSpirit - fromSpirit.reservationSpirit;
  const de =
    toSpirit.extraReservationSpirit - fromSpirit.extraReservationSpirit;
  const spiritDelta = formatSpiritReservationDelta(dr, de);
  return spiritDelta ? `${base} / ${spiritDelta}` : base;
}

function hasSpiritReservationTotals(spirit: SpiritReservationTotals) {
  return spirit.reservationSpirit > 0 || spirit.extraReservationSpirit > 0;
}

function collectSupportNames(links: BuildStage["skillLinks"]) {
  const names = new Set<string>();
  for (const entry of links) {
    for (const part of parseSkillLinkParts(skillLinkText(entry)).slice(1)) {
      names.add(part);
    }
  }
  return names;
}

function collectMainNames(links: BuildStage["skillLinks"]) {
  return new Set(
    links
      .map((entry) => parseSkillLinkParts(skillLinkText(entry))[0])
      .filter(Boolean),
  );
}

function addCounted(
  bucket: Map<number, Map<string, { count: number; part: TransitionGemPart }>>,
  level: number,
  key: string,
  part: TransitionGemPart,
) {
  if (!bucket.has(level)) {
    bucket.set(level, new Map());
  }
  const group = bucket.get(level)!;
  const existing = group.get(key);
  const count = (existing?.count ?? 0) + 1;
  group.set(key, { count, part: { ...part, count } });
}

function displayLevelForNewMain(
  mainName: string,
  toStage: BuildStage,
  gemIndex: GemIndex,
  maxSkillLevel: number,
): number {
  if (isMainSkillName(mainName, toStage.mainSkills)) {
    return maxSkillLevel;
  }
  return gemIndex.getCutLevel(mainName) ?? 1;
}

function bucketToLines(
  bucket: Map<number, Map<string, { count: number; part: TransitionGemPart }>>,
): TransitionGemLine[] {
  return [...bucket.entries()]
    .sort(([left], [right]) => left - right)
    .map(([level, group]) => {
      const parts = [...group.values()].map(({ count, part }) => ({
        ...part,
        count,
      }));
      const count = parts.reduce((sum, part) => sum + part.count, 0);
      return { level, count, parts };
    });
}

export function computeBuildTransition(
  fromStage: BuildStage,
  toStage: BuildStage,
  gemIndex: GemIndex,
  gemReminders: GemReminderConfig[],
): TransitionSummary {
  const [toMinLevel] = toStage.levelRange;
  const maxSkillLevel = maxSkillGemLevelAtCharacterLevel(toMinLevel, gemReminders);

  const fromSupports = collectSupportNames(fromStage.skillLinks);
  const fromMains = collectMainNames(fromStage.skillLinks);

  const supportBucket = new Map<
    number,
    Map<string, { count: number; part: TransitionGemPart }>
  >();
  const skillBucket = new Map<
    number,
    Map<string, { count: number; part: TransitionGemPart }>
  >();
  const spiritBucket = new Map<
    number,
    Map<string, { count: number; part: TransitionGemPart }>
  >();

  for (const entry of toStage.skillLinks) {
    const link = skillLinkText(entry);
    const parts = parseSkillLinkParts(link);
    const mainName = parts[0];
    if (!mainName) {
      continue;
    }

    if (!fromMains.has(mainName)) {
      const gem = gemIndex.lookupByEnglishName(mainName);
      const isSpirit = gemIndex.isSpiritSkillLink(link);
      const displayName = gem?.name ?? mainName;
      const level = displayLevelForNewMain(mainName, toStage, gemIndex, maxSkillLevel);
      const label = formatGemLabel(displayName, level);
      const emphasize = isMainSkillName(mainName, toStage.mainSkills);
      const bucket = isSpirit ? spiritBucket : skillBucket;
      addCounted(bucket, level, mainName, {
        label,
        count: 1,
        emphasize,
        spirit: isSpirit,
      });
    }

    for (const supportName of parts.slice(1)) {
      if (fromSupports.has(supportName)) {
        continue;
      }
      const gem = gemIndex.lookupByEnglishName(supportName);
      const level = gem?.cut_level ?? 1;
      const label = formatGemLabel(gem?.name ?? supportName, level);
      let supportAttribute: TransitionGemPart["supportAttribute"];
      if (gem) {
        const strength = gem.support_required_strength ?? 0;
        const dexterity = gem.support_required_dexterity ?? 0;
        const intelligence = gem.support_required_intelligence ?? 0;
        if (strength >= dexterity && strength >= intelligence && strength > 0) {
          supportAttribute = "strength";
        } else if (dexterity >= intelligence && dexterity > 0) {
          supportAttribute = "dexterity";
        } else if (intelligence > 0) {
          supportAttribute = "intelligence";
        }
      }
      addCounted(supportBucket, level, supportName, {
        label,
        count: 1,
        supportAttribute,
      });
    }
  }

  const fromAttributes = gemIndex.sumSupportAttributes(fromStage.skillLinks);
  const toAttributes = gemIndex.sumSupportAttributes(toStage.skillLinks);
  const fromSpirit = gemIndex.sumSpiritReservation(fromStage.skillLinks);
  const toSpirit = gemIndex.sumSpiritReservation(toStage.skillLinks);
  const hasAttributeTotals =
    fromAttributes.strength > 0 ||
    fromAttributes.dexterity > 0 ||
    fromAttributes.intelligence > 0 ||
    toAttributes.strength > 0 ||
    toAttributes.dexterity > 0 ||
    toAttributes.intelligence > 0 ||
    hasSpiritReservationTotals(fromSpirit) ||
    hasSpiritReservationTotals(toSpirit);

  return {
    toStageLabel: toStage.label,
    attributes: hasAttributeTotals
      ? {
          from: formatAttributeTotals(fromAttributes, fromSpirit),
          to: formatAttributeTotals(toAttributes, toSpirit),
          delta: formatAttributeDelta(
            fromAttributes,
            toAttributes,
            fromSpirit,
            toSpirit,
          ),
        }
      : undefined,
    supports: bucketToLines(supportBucket),
    skills: bucketToLines(skillBucket),
    spirits: bucketToLines(spiritBucket),
  };
}

export function transitionHasGemChanges(summary: TransitionSummary) {
  return (
    summary.supports.length > 0 ||
    summary.skills.length > 0 ||
    summary.spirits.length > 0
  );
}

export function transitionHasContent(summary: TransitionSummary) {
  return transitionHasGemChanges(summary) || summary.attributes !== undefined;
}
