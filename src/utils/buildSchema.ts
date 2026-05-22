import type { BuildGearPlan, BuildInfo, BuildStage } from "../types";
import { normalizeSkillLink, skillLinkText } from "./buildSkillLinks";
import { parseSkillLinkParts } from "./gemIndex";

export function isStageWeaponGear(gear: BuildGearPlan): boolean {
  return (
    gear.slot === "weapon" ||
    gear.slot === "offhand" ||
    gear.category === "權杖"
  );
}

/** v1: merge root gear with stage weapon overrides. */
export function mergeLegacyGear(
  rootGear: BuildGearPlan[],
  overrides: BuildGearPlan[],
): BuildGearPlan[] {
  const shared = rootGear.filter((gear) => !isStageWeaponGear(gear));
  const overrideWeapons = overrides.filter(isStageWeaponGear);
  const rootWeapons = rootGear.filter(isStageWeaponGear);
  const weapons = overrideWeapons.length > 0 ? overrideWeapons : rootWeapons;
  return [...weapons, ...shared];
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
  const current = gearWithBasePool(resolveStageGear(build, stageIndex));
  const previous = gearWithBasePool(resolveStageGear(build, stageIndex - 1));
  return gearPlansEqual(current, previous);
}

function gearWithBasePool(gear: BuildGearPlan[]): BuildGearPlan[] {
  return gear.filter((plan) => plan.basePool.length > 0);
}

function skillLinkHasContent(link: BuildStage["skillLinks"][number]): boolean {
  return parseSkillLinkParts(skillLinkText(normalizeSkillLink(link))).length > 0;
}

function normalizeStageGearForSave(
  build: BuildInfo,
  stageIndex: number,
): Pick<BuildStage, "gear" | "gearSameAsPrevious"> {
  const effectiveGear = gearWithBasePool(resolveStageGear(build, stageIndex));
  if (stageIndex > 0) {
    const previousGear = gearWithBasePool(resolveStageGear(build, stageIndex - 1));
    if (gearPlansEqual(effectiveGear, previousGear)) {
      return { gear: [], gearSameAsPrevious: true };
    }
  }
  return {
    gear: structuredClone(effectiveGear),
    gearSameAsPrevious: undefined,
  };
}

type LegacyBuildStage = BuildStage & { gearOverrides?: BuildGearPlan[] };
type LegacyBuildInfo = BuildInfo & { gear?: BuildGearPlan[] };

export function migrateBuildInfo(raw: LegacyBuildInfo): BuildInfo {
  const hasLegacyRootGear = (raw.gear?.length ?? 0) > 0;
  const hasLegacyOverrides = raw.stages.some(
    (stage) => ((stage as LegacyBuildStage).gearOverrides?.length ?? 0) > 0,
  );

  if (
    (raw.schemaVersion ?? 0) >= 2 &&
    !hasLegacyRootGear &&
    !hasLegacyOverrides
  ) {
    return normalizeV2Build(raw);
  }

  const rootGear = raw.gear ?? [];
  const migratedStages: BuildStage[] = raw.stages.map((stage) => {
    const legacy = stage as LegacyBuildStage;
    const { gearOverrides, gear: _existing, ...rest } = legacy;
    void _existing;

    let gear: BuildGearPlan[];
    if ((gearOverrides?.length ?? 0) > 0) {
      gear = mergeLegacyGear(rootGear, gearOverrides ?? []);
    } else {
      gear = structuredClone(rootGear);
    }

    return {
      ...rest,
      gear,
      gearSameAsPrevious: false,
    };
  });

  for (let index = 1; index < migratedStages.length; index += 1) {
    const previousGear = migratedStages[index - 1].gear ?? [];
    const currentGear = migratedStages[index].gear ?? [];
    if (gearPlansEqual(previousGear, currentGear)) {
      migratedStages[index] = {
        ...migratedStages[index],
        gearSameAsPrevious: true,
        gear: [],
      };
    }
  }

  const { gear: _rootGear, ...restBuild } = raw;
  void _rootGear;

  return normalizeV2Build({
    ...restBuild,
    schemaVersion: 2,
    stages: migratedStages,
  });
}

function normalizeV2Build(build: LegacyBuildInfo): BuildInfo {
  const { gear: _rootGear, ...rest } = build;
  void _rootGear;
  return {
    ...rest,
    schemaVersion: Math.max(rest.schemaVersion ?? 2, 2),
    stages: rest.stages.map((stage, index) => {
      const legacy = stage as LegacyBuildStage;
      const { gearOverrides, ...clean } = legacy;
      void gearOverrides;
      return {
        ...clean,
        gear: clean.gearSameAsPrevious ? [] : (clean.gear ?? []),
        gearSameAsPrevious:
          index > 0 ? !!clean.gearSameAsPrevious : undefined,
      };
    }),
  };
}

export function prepareBuildForSave(build: BuildInfo): BuildInfo {
  const migrated = migrateBuildInfo(build as LegacyBuildInfo);
  return {
    ...migrated,
    schemaVersion: 2,
    stages: migrated.stages.map((stage, index) => {
      const gearFields = normalizeStageGearForSave(migrated, index);
      return {
        ...stage,
        ...gearFields,
        skillLinks: stage.skillLinks.filter(skillLinkHasContent),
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
