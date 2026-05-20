import type { BuildGearPlan, BuildInfo, BuildStage } from "../types";

function isStageWeaponGear(gear: BuildGearPlan): boolean {
  return gear.slot === "weapon" || gear.category === "權杖";
}

export function gearPlansForStage(
  build: BuildInfo,
  stage?: BuildStage,
): BuildGearPlan[] {
  const rootGear = build.gear ?? [];
  const shared = rootGear.filter((gear) => !isStageWeaponGear(gear));
  const rootWeapons = rootGear.filter(isStageWeaponGear);
  const overrideWeapons =
    stage?.gearOverrides?.filter(isStageWeaponGear) ?? [];
  const weapons = overrideWeapons.length > 0 ? overrideWeapons : rootWeapons;
  return [...weapons, ...shared];
}
