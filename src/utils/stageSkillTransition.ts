import type {
  BuildInfo,
  BuildStage,
  BuildStageTransition,
  BuildStageTransitionBucket,
} from "../types";
import type { GemIndex } from "./gemIndex";
import { computeBuildStageTransitionBySlug } from "./buildTransition";

export function emptyStageForTransition(): BuildStage {
  return {
    id: "__empty__",
    label: "",
    levelRange: [1, 1],
    skillLinks: [],
    mainSkillRefs: [],
    passives: [],
    gear: [],
  };
}

export function isStructuredStageTransition(
  value: BuildStage["transition"],
): value is BuildStageTransition {
  return (
    !!value &&
    !Array.isArray(value) &&
    typeof value === "object" &&
    Array.isArray(value.supports) &&
    Array.isArray(value.skills) &&
    Array.isArray(value.spirits)
  );
}

export function isStageTransitionEmpty(transition: BuildStageTransition): boolean {
  return (
    !transition.attributes &&
    transition.supports.length === 0 &&
    transition.skills.length === 0 &&
    transition.spirits.length === 0
  );
}

export function transitionHasDisplayContent(
  transition: BuildStageTransition | undefined,
): boolean {
  if (!transition || !isStructuredStageTransition(transition)) {
    return false;
  }
  return !isStageTransitionEmpty(transition);
}

function syncBuckets(
  storedBuckets: BuildStageTransitionBucket[],
  computedBuckets: BuildStageTransitionBucket[],
): BuildStageTransitionBucket[] {
  const computedByLevel = new Map(
    computedBuckets.map((bucket) => [bucket.level, new Set(bucket.gemRefs)]),
  );
  const result: BuildStageTransitionBucket[] = [];

  for (const storedBucket of storedBuckets) {
    const allowed = computedByLevel.get(storedBucket.level);
    if (!allowed) {
      continue;
    }
    const gemRefs = storedBucket.gemRefs.filter((slug) => allowed.has(slug));
    if (gemRefs.length) {
      result.push({ level: storedBucket.level, gemRefs: [...gemRefs] });
    }
  }

  for (const computedBucket of computedBuckets) {
    let target = result.find((bucket) => bucket.level === computedBucket.level);
    if (!target) {
      if (computedBucket.gemRefs.length) {
        result.push({
          level: computedBucket.level,
          gemRefs: [...computedBucket.gemRefs],
        });
      }
      continue;
    }
    const existing = new Set(target.gemRefs);
    for (const slug of computedBucket.gemRefs) {
      if (!existing.has(slug)) {
        target.gemRefs.push(slug);
      }
    }
  }

  result.sort((left, right) => left.level - right.level);
  return result;
}

/** Keep user ordering; drop removed gems; append newly added gems at bucket end. */
export function syncTransitionWithSkillLinks(
  stored: BuildStageTransition | undefined,
  computed: BuildStageTransition,
): BuildStageTransition {
  const base = isStructuredStageTransition(stored) ? stored : undefined;
  return {
    attributes: computed.attributes,
    supports: syncBuckets(base?.supports ?? [], computed.supports),
    skills: syncBuckets(base?.skills ?? [], computed.skills),
    spirits: syncBuckets(base?.spirits ?? [], computed.spirits),
  };
}

/** BD Manager: bucket gems by each skill/support default cut_level (no character level). */
export function computeStageTransition(
  fromStage: BuildStage,
  toStage: BuildStage,
  gemIndex: GemIndex,
): BuildStageTransition {
  return computeBuildStageTransitionBySlug(fromStage, toStage, gemIndex);
}

export function resolveStageTransition(
  fromStage: BuildStage,
  toStage: BuildStage,
  stored: BuildStage["transition"],
  gemIndex: GemIndex,
): BuildStageTransition {
  const computed = computeStageTransition(fromStage, toStage, gemIndex);
  if (isStructuredStageTransition(stored) && !isStageTransitionEmpty(stored)) {
    return syncTransitionWithSkillLinks(stored, computed);
  }
  return computed;
}

/** Fill only stages whose transition is missing or empty; preserve stored order. */
export function initializeEmptyStageTransitions(
  build: BuildInfo,
  gemIndex: GemIndex,
): BuildInfo {
  let changed = false;
  const stages = build.stages.map((stage, stageIndex) => {
    if (
      isStructuredStageTransition(stage.transition) &&
      !isStageTransitionEmpty(stage.transition)
    ) {
      return stage;
    }
    const fromStage =
      stageIndex > 0 ? build.stages[stageIndex - 1] : emptyStageForTransition();
    const computed = computeStageTransition(fromStage, stage, gemIndex);
    if (isStageTransitionEmpty(computed)) {
      return stage;
    }
    changed = true;
    return { ...stage, transition: computed };
  });
  if (!changed) {
    return build;
  }
  return { ...build, stages };
}

export function finalizeStageTransitionForSave(
  fromStage: BuildStage,
  toStage: BuildStage,
  stored: BuildStage["transition"],
  gemIndex: GemIndex,
): BuildStageTransition {
  const computed = computeStageTransition(fromStage, toStage, gemIndex);
  if (isStructuredStageTransition(stored) && !isStageTransitionEmpty(stored)) {
    return syncTransitionWithSkillLinks(stored, computed);
  }
  return computed;
}

export type BuildStageTransitionKind = keyof Pick<
  BuildStageTransition,
  "supports" | "skills" | "spirits"
>;

export function updateTransitionBucketGemRefs(
  transition: BuildStageTransition,
  kind: keyof Pick<BuildStageTransition, "supports" | "skills" | "spirits">,
  level: number,
  gemRefs: string[],
): BuildStageTransition {
  const buckets = transition[kind].map((bucket) =>
    bucket.level === level ? { ...bucket, gemRefs: [...gemRefs] } : bucket,
  );
  return { ...transition, [kind]: buckets };
}
