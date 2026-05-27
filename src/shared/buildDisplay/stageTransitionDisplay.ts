import type { BuildInfo, BuildStage, BuildStageTransition } from "../../types";
import type { GemIndex } from "../../utils/gemIndex";
import {
  emptyStageForTransition,
  isStructuredStageTransition,
  isStageTransitionEmpty,
  resolveStageTransition,
} from "../../utils/stageSkillTransition";

export function transitionFromStageIndex(
  build: BuildInfo,
  stageIndex: number,
): { fromStage: BuildStage; stage: BuildStage } | null {
  const stage = build.stages[stageIndex];
  if (!stage) {
    return null;
  }
  const fromStage =
    stageIndex > 0 ? build.stages[stageIndex - 1] : emptyStageForTransition();
  return { fromStage, stage };
}

export function resolveDisplayTransitionForStage(
  build: BuildInfo,
  stage: BuildStage,
  gemIndex: GemIndex,
): BuildStageTransition | null {
  const stageIndex = build.stages.findIndex((entry) => entry.id === stage.id);
  if (stageIndex < 0) {
    return null;
  }
  const fromStage =
    stageIndex > 0 ? build.stages[stageIndex - 1] : emptyStageForTransition();
  if (!isStructuredStageTransition(stage.transition)) {
    return null;
  }
  return resolveStageTransition(
    fromStage,
    stage,
    stage.transition,
    gemIndex,
  );
}

export function stageHasDisplayableTransition(
  build: BuildInfo,
  stage: BuildStage | undefined,
  gemIndex: GemIndex | null,
): boolean {
  if (!stage || !gemIndex) {
    return false;
  }
  const resolved = resolveDisplayTransitionForStage(build, stage, gemIndex);
  return Boolean(resolved && !isStageTransitionEmpty(resolved));
}
