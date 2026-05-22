#!/usr/bin/env node
/**
 * Validates data/build/*.json schema v2 and stage gear resolution invariants.
 * Usage: node scripts/check_build_schema.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const buildDir = path.join(repoRoot, "data", "build");

function resolveStageGear(stages, stageIndex) {
  const stage = stages[stageIndex];
  if (!stage) {
    return [];
  }
  if (stage.gear?.length) {
    return stage.gear;
  }
  if (stage.gearSameAsPrevious && stageIndex > 0) {
    return resolveStageGear(stages, stageIndex - 1);
  }
  return [];
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

let checked = 0;

for (const fileName of fs.readdirSync(buildDir)) {
  if (!fileName.endsWith(".json")) {
    continue;
  }
  checked += 1;
  const filePath = path.join(buildDir, fileName);
  const rawText = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const build = JSON.parse(rawText);

  assert(
    build.schemaVersion >= 2,
    `${fileName}: schemaVersion must be >= 2`,
  );
  assert(
    !Object.prototype.hasOwnProperty.call(build, "gear"),
    `${fileName}: root gear[] must be removed (schema v2)`,
  );
  assert(Array.isArray(build.stages), `${fileName}: stages must be an array`);

  for (const stage of build.stages) {
    assert(
      !Object.prototype.hasOwnProperty.call(stage, "gearOverrides"),
      `${fileName} stage ${stage.id}: gearOverrides must be removed`,
    );
    if (stage.gearSameAsPrevious) {
      assert(
        Array.isArray(stage.gear) && stage.gear.length === 0,
        `${fileName} stage ${stage.id}: gearSameAsPrevious requires gear: []`,
      );
    }
  }

  for (let index = 0; index < build.stages.length; index += 1) {
    const stage = build.stages[index];
    const resolved = resolveStageGear(build.stages, index);
    assert(
      resolved.length > 0,
      `${fileName} stage ${stage.id}: resolved gear must not be empty`,
    );
  }
}

console.log(`Checked ${checked} build file(s): schema v2 OK.`);
