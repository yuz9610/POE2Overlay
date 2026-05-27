import type { BuildInfo, BuildStage } from "../types";

function stageRangeWidth(stage: BuildStage) {
  const [min, max] = stage.levelRange;
  return max - min;
}

export function stageForLevel(
  stages: BuildStage[],
  level?: number,
): BuildStage | undefined {
  if (!stages.length) {
    return undefined;
  }
  if (level === undefined || !Number.isFinite(level)) {
    return stages[0];
  }

  const matches = stages.filter((stage) => {
    const [min, max] = stage.levelRange;
    return level >= min && level <= max;
  });

  if (!matches.length) {
    const [firstMin] = stages[0].levelRange;
    const last = stages[stages.length - 1];
    const [, lastMax] = last.levelRange;
    if (level < firstMin) {
      return stages[0];
    }
    if (level > lastMax) {
      return last;
    }
    return stages[0];
  }

  return matches.reduce((best, stage) =>
    stageRangeWidth(stage) < stageRangeWidth(best) ? stage : best,
  );
}

export function transitionStages(build: BuildInfo): {
  fromStage?: BuildStage;
  toStage?: BuildStage;
  guideStage?: BuildStage;
} {
  const fromStage = build.stages[0];
  const toStage = build.stages[1];
  const guideStage =
    build.stages.find((stage) =>
      Array.isArray(stage.transition) ? stage.transition.length > 0 : Boolean(stage.transition),
    ) ??
    build.stages.find((stage) => stage.label.includes("轉換")) ??
    toStage;

  return { fromStage, toStage, guideStage };
}

export function currentStage(build: BuildInfo, level?: number): BuildStage | undefined {
  return stageForLevel(build.stages, level);
}

export function nextStage(build: BuildInfo, level?: number): BuildStage | undefined {
  const stages = build.stages;
  if (!stages.length) {
    return undefined;
  }

  const current = stageForLevel(stages, level);
  if (!current) {
    return stages[1];
  }

  const currentIndex = stages.findIndex((stage) => stage.id === current.id);
  if (currentIndex < 0 || currentIndex >= stages.length - 1) {
    return undefined;
  }

  return stages[currentIndex + 1];
}

export function shouldShowTransitionPanel(build: BuildInfo, level?: number) {
  const stage = currentStage(build, level);
  if (!stage) {
    return false;
  }
  const transition = stage.transition;
  return (
    !!transition &&
    !Array.isArray(transition) &&
    typeof transition === "object"
  );
}
