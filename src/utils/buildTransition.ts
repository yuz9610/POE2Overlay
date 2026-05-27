import { appLog } from "../shared/appLog";
import type {
  BuildStage,
  BuildStageTransition,
  BuildStageTransitionBucket,
} from "../types";
import type { GemReminderConfig } from "../reminders/types";
import type { GemIndex, SpiritReservationTotals, SupportAttributeTotals } from "./gemIndex";
import {
  formatGemLabel,
  isMainSkillRef,
  isSupportGem,
  slugToFallbackLabel,
  type SupportAttributeKind,
} from "./gemIndex";
import { skillLinkGemRefs } from "./buildSkillLinks";
import { isStructuredStageTransition } from "./stageSkillTransition";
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

function collectSupportSlugs(links: BuildStage["skillLinks"]) {
  const slugs = new Set<string>();
  for (const entry of links) {
    for (const slug of skillLinkGemRefs(entry).slice(1)) {
      slugs.add(slug);
    }
  }
  return slugs;
}

function collectMainSlugs(links: BuildStage["skillLinks"]) {
  return new Set(
    links.map((entry) => skillLinkGemRefs(entry)[0]).filter(Boolean) as string[],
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

function defaultCutLevelForGem(gemIndex: GemIndex, slug: string): number {
  return gemIndex.getCutLevel(slug) ?? 1;
}

/** Overlay: main skills use max level at stage min character level; others use cut_level. */
function displayLevelForNewMain(
  mainSlug: string,
  toStage: BuildStage,
  gemIndex: GemIndex,
  maxSkillLevel: number | undefined,
): number {
  if (maxSkillLevel !== undefined && isMainSkillRef(mainSlug, toStage.mainSkillRefs)) {
    return maxSkillLevel;
  }
  return defaultCutLevelForGem(gemIndex, mainSlug);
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

function bucketToStored(
  bucket: Map<number, Map<string, { count: number; part: TransitionGemPart }>>,
): BuildStageTransitionBucket[] {
  return [...bucket.entries()]
    .sort(([left], [right]) => left - right)
    .map(([level, group]) => ({
      level,
      gemRefs: [...group.keys()],
    }));
}

type TransitionBucketKind = "supports" | "skills" | "spirits";

function supportAttributeForTransitionSlug(
  gem: ReturnType<GemIndex["lookupBySlug"]>,
): SupportAttributeKind | undefined {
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

function transitionPartFromSlug(
  slug: string,
  kind: TransitionBucketKind,
  toStage: BuildStage,
  gemIndex: GemIndex,
): TransitionGemPart {
  const gem = gemIndex.lookupBySlug(slug);
  const part: TransitionGemPart = {
    label: gemIndex.getDisplayName(slug),
    count: 1,
  };
  if (kind === "skills") {
    part.emphasize = isMainSkillRef(slug, toStage.mainSkillRefs);
    part.spirit = gemIndex.isSpiritSkillLink([slug]);
  } else if (kind === "spirits") {
    part.spirit = true;
  } else {
    part.supportAttribute = supportAttributeForTransitionSlug(gem);
  }
  return part;
}

function storedBucketsToLines(
  buckets: BuildStageTransitionBucket[],
  kind: TransitionBucketKind,
  toStage: BuildStage,
  gemIndex: GemIndex,
): TransitionGemLine[] {
  return buckets
    .map((bucket) => {
      const parts = (bucket.gemRefs ?? [])
        .map((slug) => slug.trim())
        .filter(Boolean)
        .map((slug) => transitionPartFromSlug(slug, kind, toStage, gemIndex));
      const count = parts.reduce((sum, part) => sum + part.count, 0);
      return { level: bucket.level, count, parts };
    })
    .filter((line) => line.parts.length > 0);
}

/** Overlay Transition card: persisted JSON only (no skillLinks diff fallback). */
export function isValidOverlayTransition(
  value: BuildStage["transition"],
): value is BuildStageTransition {
  return isStructuredStageTransition(value);
}

export function transitionSummaryFromStored(
  transition: BuildStageTransition,
  toStage: BuildStage,
  gemIndex: GemIndex,
): TransitionSummary {
  return {
    toStageLabel: toStage.label,
    attributes: transition.attributes,
    supports: storedBucketsToLines(
      transition.supports ?? [],
      "supports",
      toStage,
      gemIndex,
    ),
    skills: storedBucketsToLines(transition.skills ?? [], "skills", toStage, gemIndex),
    spirits: storedBucketsToLines(
      transition.spirits ?? [],
      "spirits",
      toStage,
      gemIndex,
    ),
  };
}

export function warnMissingOverlayTransition(stageId: string) {
  appLog.warn("overlay-transition", "transition.missing", { stageId });
}

export function computeBuildTransition(
  fromStage: BuildStage,
  toStage: BuildStage,
  gemIndex: GemIndex,
  gemReminders?: GemReminderConfig[],
): TransitionSummary {
  const maxSkillLevel = gemReminders
    ? maxSkillGemLevelAtCharacterLevel(toStage.levelRange[0], gemReminders)
    : undefined;

  const fromSupports = collectSupportSlugs(fromStage.skillLinks);
  const fromMains = collectMainSlugs(fromStage.skillLinks);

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
    const refs = skillLinkGemRefs(entry);
    const mainSlug = refs[0];
    if (!mainSlug) {
      continue;
    }

    if (!fromMains.has(mainSlug)) {
      const gem = gemIndex.lookupBySlug(mainSlug);
      const isSpirit = gemIndex.isSpiritSkillLink(refs);
      const displayName = gem?.name ?? slugToFallbackLabel(mainSlug);
      const level = displayLevelForNewMain(mainSlug, toStage, gemIndex, maxSkillLevel);
      const label = formatGemLabel(displayName, level);
      const emphasize = isMainSkillRef(mainSlug, toStage.mainSkillRefs);
      const bucket = isSpirit ? spiritBucket : skillBucket;
      addCounted(bucket, level, mainSlug, {
        label,
        count: 1,
        emphasize,
        spirit: isSpirit,
      });
    }

    for (const supportSlug of refs.slice(1)) {
      if (fromSupports.has(supportSlug)) {
        continue;
      }
      const gem = gemIndex.lookupBySlug(supportSlug);
      const level = gem?.cut_level ?? 1;
      const label = formatGemLabel(gem?.name ?? slugToFallbackLabel(supportSlug), level);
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
      addCounted(supportBucket, level, supportSlug, {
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

export function computeBuildStageTransition(
  fromStage: BuildStage,
  toStage: BuildStage,
  gemIndex: GemIndex,
  gemReminders?: GemReminderConfig[],
): BuildStageTransition {
  const summary = computeBuildTransition(fromStage, toStage, gemIndex, gemReminders);
  return {
    attributes: summary.attributes,
    supports: summary.supports.map((line) => ({
      level: line.level,
      gemRefs: line.parts.map((part) => part.label),
    })),
    skills: summary.skills.map((line) => ({
      level: line.level,
      gemRefs: line.parts.map((part) => part.label),
    })),
    spirits: summary.spirits.map((line) => ({
      level: line.level,
      gemRefs: line.parts.map((part) => part.label),
    })),
  };
}

export function computeBuildStageTransitionBySlug(
  fromStage: BuildStage,
  toStage: BuildStage,
  gemIndex: GemIndex,
  gemReminders?: GemReminderConfig[],
): BuildStageTransition {
  const maxSkillLevel = gemReminders
    ? maxSkillGemLevelAtCharacterLevel(toStage.levelRange[0], gemReminders)
    : undefined;
  const fromSupports = collectSupportSlugs(fromStage.skillLinks);
  const fromMains = collectMainSlugs(fromStage.skillLinks);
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
    const refs = skillLinkGemRefs(entry);
    const mainSlug = refs[0];
    if (!mainSlug) {
      continue;
    }
    if (!fromMains.has(mainSlug)) {
      const isSpirit = gemIndex.isSpiritSkillLink(refs);
      const level = displayLevelForNewMain(mainSlug, toStage, gemIndex, maxSkillLevel);
      const bucket = isSpirit ? spiritBucket : skillBucket;
      addCounted(bucket, level, mainSlug, {
        label: mainSlug,
        count: 1,
        spirit: isSpirit,
      });
    }
    for (const supportSlug of refs.slice(1)) {
      if (fromSupports.has(supportSlug)) {
        continue;
      }
      const gem = gemIndex.lookupBySlug(supportSlug);
      const level = gem?.cut_level ?? 1;
      addCounted(supportBucket, level, supportSlug, {
        label: supportSlug,
        count: 1,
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
    supports: bucketToStored(supportBucket),
    skills: bucketToStored(skillBucket),
    spirits: bucketToStored(spiritBucket),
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
