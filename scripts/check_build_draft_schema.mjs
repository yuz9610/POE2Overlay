#!/usr/bin/env node
/**
 * Validates build draft JSON (schemaVersion draft-1).
 * Usage:
 *   node scripts/check_build_draft_schema.mjs
 *   node scripts/check_build_draft_schema.mjs path/to/draft.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const draftsDir = path.join(repoRoot, "data", "build", ".drafts");

const LANGUAGE_VALUES = new Set(["zh-CN", "zh-TW", "en", "mixed"]);

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isNonEmptyString(value) {
  return typeof value === "string";
}

function assertStringField(obj, key, fileLabel, { allowEmpty = true } = {}) {
  assert(Object.prototype.hasOwnProperty.call(obj, key), `${fileLabel}: missing "${key}"`);
  assert(typeof obj[key] === "string", `${fileLabel}: "${key}" must be a string`);
  if (!allowEmpty) {
    assert(obj[key].trim().length > 0, `${fileLabel}: "${key}" must not be empty`);
  }
}

function assertStringArray(value, fileLabel, fieldName) {
  assert(Array.isArray(value), `${fileLabel}: "${fieldName}" must be an array`);
  for (const entry of value) {
    assert(typeof entry === "string", `${fileLabel}: "${fieldName}" entries must be strings`);
  }
}

/** Mirror BD Manager import normalization so on-disk legacy drafts still validate. */
function normalizeDraftForValidation(build) {
  delete build.extraHints;
  if (!Array.isArray(build.stages)) {
    return;
  }
  for (const stage of build.stages) {
    delete stage.transition;
    if (Array.isArray(stage.passives) && stage.passives.length === 0) {
      delete stage.passives;
    }
    if (!Array.isArray(stage.gear)) {
      continue;
    }
    for (const gear of stage.gear) {
      if (!Array.isArray(gear.affixes)) {
        continue;
      }
      for (const affix of gear.affixes) {
        delete affix.note;
        delete affix.source;
      }
    }
  }
}

function validateStage(stage, fileLabel, stageIndex) {
  const label = `${fileLabel} stage[${stageIndex}]`;
  assert(isNonEmptyString(stage.id), `${label}: missing "id"`);
  assert(isNonEmptyString(stage.label), `${label}: missing "label"`);
  assert(Array.isArray(stage.levelRange) && stage.levelRange.length === 2, `${label}: "levelRange" must be [min, max]`);
  assert(Array.isArray(stage.skillLinks), `${label}: "skillLinks" must be an array`);
  for (const [linkIndex, link] of stage.skillLinks.entries()) {
    assert(typeof link === "object" && link !== null, `${label} skillLinks[${linkIndex}] must be an object`);
    assert(isNonEmptyString(link.text), `${label} skillLinks[${linkIndex}]: missing "text"`);
    if (Object.prototype.hasOwnProperty.call(link, "weaponSet")) {
      assert(link.weaponSet === "set1" || link.weaponSet === "set2", `${label} skillLinks[${linkIndex}]: invalid weaponSet`);
    }
  }
  assertStringArray(stage.mainSkills, label, "mainSkills");
  assert(Array.isArray(stage.gear), `${label}: "gear" must be an array`);
  if (stage.gearSameAsPrevious) {
    assert(stage.gear.length === 0, `${label}: gearSameAsPrevious requires gear: []`);
  }
  assertStringArray(stage.notes, label, "notes");
  if (Object.prototype.hasOwnProperty.call(stage, "passives")) {
    assert(
      Array.isArray(stage.passives) && stage.passives.length === 0,
      `${label}: "passives" must be [] when present (passives not supported in draft-1)`,
    );
  }
}

function validateDraftFile(filePath) {
  const fileLabel = path.basename(filePath);
  const rawText = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  const build = JSON.parse(rawText);
  normalizeDraftForValidation(build);

  assert(build.schemaVersion === "draft-1", `${fileLabel}: schemaVersion must be "draft-1"`);

  assertStringField(build, "id", fileLabel, { allowEmpty: false });
  assertStringField(build, "name", fileLabel, { allowEmpty: false });
  assertStringField(build, "gameVersion", fileLabel);
  assertStringField(build, "language", fileLabel, { allowEmpty: false });
  assert(LANGUAGE_VALUES.has(build.language), `${fileLabel}: language must be zh-CN, zh-TW, en, or mixed`);

  assert(typeof build.source === "object" && build.source !== null, `${fileLabel}: "source" must be an object`);
  for (const key of ["site", "author", "url", "updatedAt"]) {
    assertStringField(build.source, key, fileLabel);
  }

  assert(typeof build.character === "object" && build.character !== null, `${fileLabel}: "character" must be an object`);
  assertStringArray(build.character.classes, fileLabel, "character.classes");
  assertStringArray(build.character.ascendancies, fileLabel, "character.ascendancies");

  assert(Array.isArray(build.tags), `${fileLabel}: "tags" must be an array`);
  assertStringField(build, "overview", fileLabel);

  assert(typeof build.draft === "object" && build.draft !== null, `${fileLabel}: "draft" must be an object`);
  assertStringField(build.draft, "createdAt", fileLabel, { allowEmpty: false });
  assertStringField(build.draft, "promptVersion", fileLabel, { allowEmpty: false });
  assertStringField(build.draft, "status", fileLabel, { allowEmpty: false });
  assertStringField(build.draft, "notes", fileLabel);

  assert(Array.isArray(build.stages), `${fileLabel}: "stages" must be an array`);
  assert(build.stages.length > 0, `${fileLabel}: "stages" must not be empty`);
  build.stages.forEach((stage, index) => validateStage(stage, fileLabel, index));
}

function listDraftFiles() {
  if (!fs.existsSync(draftsDir)) {
    return [];
  }
  return fs
    .readdirSync(draftsDir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => path.join(draftsDir, name));
}

const cliPaths = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
const files = cliPaths.length > 0 ? cliPaths.map((p) => path.resolve(p)) : listDraftFiles();

if (files.length === 0) {
  console.log("No draft JSON files to check.");
  process.exit(0);
}

for (const filePath of files) {
  validateDraftFile(filePath);
}

console.log(`Checked ${files.length} draft file(s): draft-1 OK.`);
