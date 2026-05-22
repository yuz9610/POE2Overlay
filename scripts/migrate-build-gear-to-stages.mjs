#!/usr/bin/env node
/**
 * One-off migration: root gear[] + gearOverrides[] -> stages[].gear + gearSameAsPrevious.
 * Usage: node scripts/migrate-build-gear-to-stages.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const buildDir = path.join(repoRoot, "data", "build");

function isStageWeaponGear(gear) {
  return (
    gear.slot === "weapon" ||
    gear.slot === "offhand" ||
    gear.category === "權杖"
  );
}

function mergeLegacyGear(rootGear, overrides) {
  const shared = rootGear.filter((gear) => !isStageWeaponGear(gear));
  const overrideWeapons = overrides.filter(isStageWeaponGear);
  const rootWeapons = rootGear.filter(isStageWeaponGear);
  const weapons = overrideWeapons.length > 0 ? overrideWeapons : rootWeapons;
  return [...weapons, ...shared];
}

function migrateBuild(raw) {
  const rootGear = raw.gear ?? [];
  const stages = raw.stages.map((stage, index) => {
    const overrides = stage.gearOverrides ?? [];
    const {
      gearOverrides: _go,
      gear: _g,
      gearSameAsPrevious: _same,
      ...rest
    } = stage;
    let gear;
    if (overrides.length > 0) {
      gear = mergeLegacyGear(rootGear, overrides);
    } else {
      gear = structuredClone(rootGear);
    }
    return { ...rest, gear, gearSameAsPrevious: false };
  });

  for (let index = 1; index < stages.length; index += 1) {
    const prev = JSON.stringify(stages[index - 1].gear ?? []);
    const curr = JSON.stringify(stages[index].gear ?? []);
    if (prev === curr) {
      stages[index] = {
        ...stages[index],
        gearSameAsPrevious: true,
        gear: [],
      };
    }
  }

  const { gear: _root, ...rest } = raw;
  return {
    ...rest,
    schemaVersion: 2,
    stages: stages.map((stage, index) => {
      if (index > 0 && stage.gearSameAsPrevious) {
        const { gearSameAsPrevious, gear, ...restStage } = stage;
        return { ...restStage, gearSameAsPrevious: true, gear: [] };
      }
      const { gearSameAsPrevious, ...restStage } = stage;
      return restStage;
    }),
  };
}

for (const fileName of fs.readdirSync(buildDir)) {
  if (!fileName.endsWith(".json")) {
    continue;
  }
  const filePath = path.join(buildDir, fileName);
  const rawText = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const raw = JSON.parse(rawText);
  if (!raw.gear && raw.schemaVersion >= 2) {
    console.log(`skip ${fileName} (already v2)`);
    continue;
  }
  const migrated = migrateBuild(raw);
  fs.writeFileSync(filePath, `${JSON.stringify(migrated, null, 2)}\n`, "utf8");
  console.log(`migrated ${fileName}`);
}
