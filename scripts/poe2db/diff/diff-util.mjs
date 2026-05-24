export function createChange({
  domain,
  kind,
  severity,
  code,
  recordId = "",
  message,
  details = {},
}) {
  return { domain, kind, severity, code, recordId, message, details };
}

export function summarizeDomainChanges(changes) {
  const summary = {
    added: 0,
    removed: 0,
    changed: 0,
    possibleRename: 0,
    errorCount: 0,
    warningCount: 0,
    infoCount: 0,
  };
  for (const change of changes) {
    if (change.kind === "added") {
      summary.added += 1;
    } else if (change.kind === "removed") {
      summary.removed += 1;
    } else if (change.kind === "changed") {
      summary.changed += 1;
    } else if (change.kind === "possible_rename") {
      summary.possibleRename += 1;
    }
    if (change.severity === "error") {
      summary.errorCount += 1;
    } else if (change.severity === "warning") {
      summary.warningCount += 1;
    } else {
      summary.infoCount += 1;
    }
  }
  return summary;
}

export function localizedValues(localized) {
  return localized?.values ?? {};
}

export function localizedSnapshot(localized, locales) {
  const values = localizedValues(localized);
  return Object.fromEntries(locales.map((locale) => [locale, values[locale] ?? ""]));
}

export function localeGaps(localized, locales) {
  const values = localizedValues(localized);
  const sourceLocale = localized?.sourceLocale;
  const missing = [];
  for (const locale of locales) {
    const value = values[locale];
    if (value === undefined || value === "") {
      missing.push(locale);
    }
  }
  if (sourceLocale && missing.includes(sourceLocale)) {
    return missing.filter((locale) => locale !== sourceLocale);
  }
  return missing;
}

export function displayNameForLocale(localized, locale) {
  return localizedValues(localized)[locale] ?? "";
}
