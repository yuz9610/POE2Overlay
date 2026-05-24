import path from "node:path";

export const SKILL_RESOURCE_FILES = {
  skill_gems: "poe2_skill_gems_tw.json",
  support_gems: "poe2_support_gems_tw.json",
  lineage_support_gems: "poe2_lineage_support_gems_tw.json",
  spirit_gems: "poe2_spirit_gems_tw.json",
};

export function resolveSkillsOutputDir(repoRoot, { dbOnly = false, stagingRoot } = {}) {
  if (dbOnly) {
    if (!stagingRoot) {
      throw new Error("stagingRoot is required when dbOnly is true");
    }
    return path.join(stagingRoot, "skills");
  }
  return path.join(repoRoot, "data", "skills");
}

export function resolveItemBasesOutputPath(repoRoot, { dbOnly = false, stagingRoot } = {}) {
  if (dbOnly) {
    if (!stagingRoot) {
      throw new Error("stagingRoot is required when dbOnly is true");
    }
    return path.join(stagingRoot, "poe2_item_bases_tw.json");
  }
  return path.join(repoRoot, "data", "poe2_item_bases_tw.json");
}

export function resolveModifiersOutputPath(repoRoot, { dbOnly = false, stagingRoot } = {}) {
  if (dbOnly) {
    if (!stagingRoot) {
      throw new Error("stagingRoot is required when dbOnly is true");
    }
    return path.join(stagingRoot, "poe2_modifiers_tw.json");
  }
  return path.join(repoRoot, "data", "poe2_modifiers_tw.json");
}
