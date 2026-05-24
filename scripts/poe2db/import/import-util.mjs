import fs from "node:fs";

export function localeValue(localized, locale = "zh-TW") {
  if (!localized || typeof localized !== "object") {
    return "";
  }
  const value = localized.values?.[locale];
  return typeof value === "string" ? value.trim() : "";
}

export function atomicWriteJson(filePath, value, writeJsonFile) {
  const tempPath = `${filePath}.tmp`;
  writeJsonFile(tempPath, value);
  fs.renameSync(tempPath, filePath);
}
