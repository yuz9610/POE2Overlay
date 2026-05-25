import fs from "node:fs";
import { LOCALES } from "../poe2db_catalog_util.mjs";

/** Locales required for catalog import (blocking gate). */
export const IMPORT_LOCALES = [...LOCALES];

export function localeValue(localized, locale = "zh-TW") {
  if (!localized || typeof localized !== "object") {
    return "";
  }
  const value = localized.values?.[locale];
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Ensure every locale in `locales` has a non-empty string in localized.values.
 * @throws {Error} when import must block
 */
export function requireAllLocaleValues(
  localized,
  { fieldLabel, recordId, locales = IMPORT_LOCALES } = {},
) {
  if (!localized || typeof localized !== "object") {
    throw new Error(
      `Import blocked: ${fieldLabel} missing localized object for ${recordId}`,
    );
  }
  const values = localized.values ?? {};
  const missing = [];
  for (const locale of locales) {
    const value = values[locale];
    if (typeof value !== "string" || value.trim() === "") {
      missing.push(locale);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `Import blocked: ${fieldLabel} missing locales [${missing.join(", ")}] for ${recordId}`,
    );
  }
  return localized;
}

/**
 * Fill missing locale strings from sourceLocale, then zh-TW, then any present value.
 * Used when force import bypasses the all-locale gate.
 */
export function fillMissingLocaleValues(
  localized,
  { fieldLabel, recordId, locales = IMPORT_LOCALES } = {},
) {
  if (!localized || typeof localized !== "object") {
    return localizedFromValues(Object.fromEntries(locales.map((locale) => [locale, ""])));
  }
  const sourceLocale = localized.sourceLocale ?? "zh-TW";
  const values = { ...(localized.values ?? {}) };
  const fallback =
    (typeof values[sourceLocale] === "string" && values[sourceLocale].trim()) ||
    (typeof values["zh-TW"] === "string" && values["zh-TW"].trim()) ||
    locales
      .map((locale) => values[locale])
      .find((value) => typeof value === "string" && value.trim()) ||
    "";
  for (const locale of locales) {
    if (typeof values[locale] !== "string" || values[locale].trim() === "") {
      values[locale] = fallback;
    }
  }
  return {
    ...localized,
    sourceLocale,
    values,
  };
}

/**
 * Strict locale check for normal import; fill fallbacks when force import is enabled.
 */
export function prepareLocaleValuesForImport(
  localized,
  { force = false, fieldLabel, recordId, locales = IMPORT_LOCALES } = {},
) {
  if (force) {
    return fillMissingLocaleValues(localized, { fieldLabel, recordId, locales });
  }
  return requireAllLocaleValues(localized, { fieldLabel, recordId, locales });
}

export function localizedFromValues(values, sourceLocale = "zh-TW") {
  return {
    sourceLocale,
    values: { ...values },
  };
}

export function atomicWriteJson(filePath, value, writeJsonFile) {
  const tempPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  writeJsonFile(tempPath, value);
  let lastError = null;
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    try {
      fs.renameSync(tempPath, filePath);
      return;
    } catch (error) {
      lastError = error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(50 * attempt, 500));
    }
  }
  try {
    fs.rmSync(tempPath, { force: true });
  } catch {
    // Best effort cleanup; keep the original rename error below.
  }
  throw new Error(
    `Failed to move temp JSON '${tempPath}' to '${filePath}': ${lastError?.message ?? "unknown error"}`,
  );
}

/**
 * Write schemaVersion 3 import staging document with full locale list.
 */
export function writeLocaleCatalogDocument(
  filePath,
  rows,
  writeJsonFile,
  { locales = IMPORT_LOCALES, sourceLocale = "zh-TW" } = {},
) {
  atomicWriteJson(
    filePath,
    {
      schemaVersion: 3,
      sourceLocale,
      locales: [...locales],
      rows,
    },
    writeJsonFile,
  );
}
