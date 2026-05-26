import i18nDefault, { type Resource, type i18n as I18nInstance } from "i18next";
import { initReactI18next } from "react-i18next";
import type { UiLocaleId } from "../types";
import { appLog } from "../shared/appLog";

/** All UI chrome locales supported by I030-08. */
export const UI_LOCALES: ReadonlyArray<{
  id: UiLocaleId;
  nativeLabel: string;
}> = [
  { id: "zh-TW", nativeLabel: "繁體中文" },
  { id: "zh-CN", nativeLabel: "简体中文" },
  { id: "en", nativeLabel: "English" },
];

const SUPPORTED_IDS: readonly string[] = UI_LOCALES.map((entry) => entry.id);

export const DEFAULT_UI_LOCALE: UiLocaleId = "zh-TW";

export function isSupportedUiLocale(value: unknown): value is UiLocaleId {
  return typeof value === "string" && SUPPORTED_IDS.includes(value);
}

/** Coerce any incoming value to a supported UI locale; default zh-TW. */
export function resolveUiLocale(value: unknown): UiLocaleId {
  return isSupportedUiLocale(value) ? value : DEFAULT_UI_LOCALE;
}

export type BinaryId = "overlay" | "bd-manager" | "catalog-dev";

export interface InitI18nOptions {
  binary: BinaryId;
  /** Default namespace lookups when `t("foo.bar")` is called without a `ns` prefix. */
  defaultNs: string;
  /** All translation resources keyed by locale → namespace → key tree. */
  resources: Resource;
  /** Initial language (already resolved); falls back to {@link DEFAULT_UI_LOCALE}. */
  language: UiLocaleId;
}

function logTargetFor(binary: BinaryId): string {
  return `${binary}-ui-i18n`;
}

/** Build an isolated i18next instance for a single binary.
 *
 * Each binary (Overlay / BD Manager / Catalog Dev) gets its own instance so
 * locale changes in one window cannot bleed into another. Resources are
 * bundled (no http backend) — this keeps the offline desktop self-contained.
 *
 * Fallback chain: chosen locale → `zh-TW` → `en` → key. Missing keys are
 * forwarded to {@link appLog} so all three frontends share one log target
 * convention (`<binary>-ui-i18n`).
 */
export async function createI18nInstance({
  binary,
  defaultNs,
  resources,
  language,
}: InitI18nOptions): Promise<I18nInstance> {
  const initial = resolveUiLocale(language);
  const target = logTargetFor(binary);
  const namespaces = collectNamespaces(resources);
  const fallback = (defaultNs && !namespaces.includes(defaultNs))
    ? [defaultNs, ...namespaces]
    : namespaces.length > 0
      ? namespaces
      : [defaultNs];
  const instance = i18nDefault.createInstance();
  await instance.use(initReactI18next).init({
    resources,
    lng: initial,
    fallbackLng: ["zh-TW", "en"],
    supportedLngs: SUPPORTED_IDS as string[],
    defaultNS: defaultNs,
    ns: fallback,
    interpolation: { escapeValue: false },
    returnNull: false,
    saveMissing: true,
    missingKeyHandler: (_lngs, ns, key) => {
      appLog.warn(target, "key.missing", { ns, key });
    },
  });
  appLog.info(target, "init.ready", {
    binary,
    language: initial,
    defaultNs,
    namespaces: fallback,
  });
  return instance;
}

function collectNamespaces(resources: Resource): string[] {
  const seen = new Set<string>();
  for (const localeBundle of Object.values(resources)) {
    if (!localeBundle || typeof localeBundle !== "object") {
      continue;
    }
    for (const ns of Object.keys(localeBundle as Record<string, unknown>)) {
      seen.add(ns);
    }
  }
  return [...seen];
}

/** Switch the active UI locale on a given i18next instance.
 *
 * No-ops when the requested locale is identical to the current language so the
 * caller can call this safely from controlled `<select onChange>`. Logs both
 * `from` and `to` for each successful change so QA can correlate the trio's
 * log files when running independence checks.
 */
export async function setI18nLanguage(
  instance: I18nInstance,
  binary: BinaryId,
  next: UiLocaleId,
): Promise<void> {
  const target = logTargetFor(binary);
  const resolved = resolveUiLocale(next);
  const from = resolveUiLocale(instance.language);
  if (from === resolved) {
    return;
  }
  await instance.changeLanguage(resolved);
  appLog.info(target, "language.changed", { from, to: resolved });
}
