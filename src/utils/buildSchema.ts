import type {
  BuildGearAffix,
  BuildGearPlan,
  BuildInfo,
  BuildStage,
} from "../types";
import { SUPPORTED_BUILD_SCHEMA_VERSION } from "../types";
import type { GemIndex } from "./gemIndex";
import {
  emptyStageForTransition,
  finalizeStageTransitionForSave,
} from "./stageSkillTransition";

export function isStageWeaponGear(gear: BuildGearPlan): boolean {
  return gear.slot === "weapon" || gear.slot === "offhand";
}

export function resolveStageGear(
  build: BuildInfo,
  stageIndex: number,
): BuildGearPlan[] {
  const stage = build.stages[stageIndex];
  if (!stage) {
    return [];
  }
  if (stage.gear?.length) {
    return stage.gear;
  }
  if (stage.gearSameAsPrevious && stageIndex > 0) {
    return resolveStageGear(build, stageIndex - 1);
  }
  return [];
}

export function gearPlansForStage(
  build: BuildInfo,
  stage?: BuildStage,
): BuildGearPlan[] {
  if (!stage) {
    return [];
  }
  const stageIndex = build.stages.findIndex((entry) => entry.id === stage.id);
  if (stageIndex < 0) {
    if (stage.gearSameAsPrevious) {
      return [];
    }
    return stage.gear ?? [];
  }
  return resolveStageGear(build, stageIndex);
}

function gearPlansEqual(left: BuildGearPlan[], right: BuildGearPlan[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export function gearSameAsPreviousStage(
  build: BuildInfo,
  stageIndex: number,
): boolean {
  if (stageIndex <= 0) {
    return false;
  }
  const current = gearWithContent(resolveStageGear(build, stageIndex));
  const previous = gearWithContent(resolveStageGear(build, stageIndex - 1));
  return gearPlansEqual(current, previous);
}

function gearWithContent(gear: BuildGearPlan[]): BuildGearPlan[] {
  return gear.filter(
    (plan) =>
      plan.baseRefs.length > 0 ||
      plan.affixes.length > 0 ||
      Boolean(plan.upgradeByAffix),
  );
}

function skillLinkHasContent(link: BuildStage["skillLinks"][number]): boolean {
  return (link.gemRefs ?? []).some((slug) => slug.trim().length > 0);
}

function sanitizeAffixForSave(affix: BuildGearAffix): BuildGearAffix {
  const {
    templateMatchPending: _pending,
    ...rest
  } = affix;
  return rest;
}

function sanitizeGearPlanForSave(plan: BuildGearPlan): BuildGearPlan {
  const {
    candidateUpgradeByAffix: _candidate,
    categorySlugSource: _slugSource,
    ...rest
  } = plan;
  return {
    ...rest,
    affixes: plan.affixes.map(sanitizeAffixForSave),
    upgradeByAffix: plan.upgradeByAffix
      ? sanitizeAffixForSave(plan.upgradeByAffix)
      : undefined,
  };
}

function normalizeStageGearForSave(
  build: BuildInfo,
  stageIndex: number,
): Pick<BuildStage, "gear" | "gearSameAsPrevious"> {
  const effectiveGear = gearWithContent(resolveStageGear(build, stageIndex));
  if (stageIndex > 0) {
    const previousGear = gearWithContent(resolveStageGear(build, stageIndex - 1));
    if (gearPlansEqual(effectiveGear, previousGear)) {
      return { gear: [], gearSameAsPrevious: true };
    }
  }
  return {
    gear: effectiveGear.map(sanitizeGearPlanForSave),
    gearSameAsPrevious: undefined,
  };
}

/**
 * Build JSON 1.0 only. v2 / v1 builds are no longer supported at runtime;
 * existing on-disk files were migrated to 1.0 offline (see I030-09).
 */
export function ensureSupportedBuild(raw: BuildInfo): BuildInfo {
  if (raw.schemaVersion !== SUPPORTED_BUILD_SCHEMA_VERSION) {
    throw new Error(
      `unsupported build schemaVersion ${JSON.stringify(raw.schemaVersion)} (expected ${JSON.stringify(SUPPORTED_BUILD_SCHEMA_VERSION)})`,
    );
  }
  return {
    ...raw,
    stages: raw.stages.map((stage, index) => ({
      ...stage,
      gear: stage.gearSameAsPrevious ? [] : (stage.gear ?? []),
      gearSameAsPrevious:
        index > 0 ? !!stage.gearSameAsPrevious : undefined,
    })),
  };
}

export function prepareBuildForSave(build: BuildInfo): BuildInfo {
  const normalized = ensureSupportedBuild(build);
  return {
    ...normalized,
    schemaVersion: SUPPORTED_BUILD_SCHEMA_VERSION,
    stages: normalized.stages.map((stage, index) => {
      const gearFields = normalizeStageGearForSave(normalized, index);
      return {
        ...stage,
        ...gearFields,
        skillLinks: stage.skillLinks.filter(skillLinkHasContent),
      };
    }),
  };
}

interface TransitionComputeDeps {
  gemIndex: GemIndex;
}

export function prepareBuildForSaveWithCatalog(
  build: BuildInfo,
  deps: TransitionComputeDeps,
): BuildInfo {
  const normalized = ensureSupportedBuild(build);
  const normalizedStages = normalized.stages.map((stage, index) => {
    const gearFields = normalizeStageGearForSave(normalized, index);
    return {
      ...stage,
      ...gearFields,
      skillLinks: stage.skillLinks.filter(skillLinkHasContent),
    };
  });
  return {
    ...normalized,
    schemaVersion: SUPPORTED_BUILD_SCHEMA_VERSION,
    stages: normalizedStages.map((stage, index) => {
      const fromStage =
        index > 0 ? normalizedStages[index - 1] : emptyStageForTransition();
      const transition = finalizeStageTransitionForSave(
        fromStage,
        stage,
        stage.transition,
        deps.gemIndex,
      );
      return {
        ...stage,
        transition,
      };
    }),
  };
}

export function setStageGearSameAsPrevious(
  build: BuildInfo,
  stageIndex: number,
  sameAsPrevious: boolean,
): BuildInfo {
  const stages = [...build.stages];
  const stage = stages[stageIndex];
  if (!stage || stageIndex <= 0) {
    return build;
  }

  if (sameAsPrevious) {
    stages[stageIndex] = {
      ...stage,
      gearSameAsPrevious: true,
      gear: [],
    };
  } else {
    const inherited = resolveStageGear(
      { ...build, stages },
      stageIndex - 1,
    );
    stages[stageIndex] = {
      ...stage,
      gearSameAsPrevious: false,
      gear: structuredClone(inherited),
    };
  }

  return { ...build, stages };
}
