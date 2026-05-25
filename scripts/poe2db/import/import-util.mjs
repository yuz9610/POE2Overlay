import fs from "node:fs";
import { LOCALES } from "../../poe2db_catalog_util.mjs";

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
  const tempPath = `${filePath}.tmp`;
  writeJsonFile(tempPath, value);
  fs.renameSync(tempPath, filePath);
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
