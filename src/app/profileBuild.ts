export interface ProfileBuildContext {
  activeBuildFile: string;
  effectiveBuildFile: string;
  missingBuildFile: string | null;
}

export function resolveProfileBuildContext(
  activeBuildFile: string,
  buildFiles: string[],
): ProfileBuildContext {
  const normalized = activeBuildFile.trim();
  if (!normalized) {
    return {
      activeBuildFile: normalized,
      effectiveBuildFile: "",
      missingBuildFile: null,
    };
  }
  if (!buildFiles.includes(normalized)) {
    return {
      activeBuildFile: normalized,
      effectiveBuildFile: "",
      missingBuildFile: normalized,
    };
  }
  return {
    activeBuildFile: normalized,
    effectiveBuildFile: normalized,
    missingBuildFile: null,
  };
}

export function formatMissingBuildWarning(buildFile: string) {
  return `找不到 BD 檔案「${buildFile}」。已以無 BD 狀態顯示；請在設定 → 角色 Profile 重新選擇，或將檔案放回 data/build/。`;
}
