import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { saveCatalogDevSettings } from "../src/api/tauri";
import { setI18nLanguage, UI_LOCALES, resolveUiLocale } from "../src/i18n";
import type {
  CatalogDevBrowseDomainId,
  CatalogLocaleId,
} from "../src/types";
import { BROWSE_DOMAINS, CatalogBrowser } from "./browse/CatalogBrowser";
import { PipelinePanel } from "./pipeline/PipelinePanel";
import { appLog } from "../src/shared/appLog";

type CatalogView = CatalogDevBrowseDomainId | "pipeline" | "diagnostics";

export default function App() {
  const { t, i18n } = useTranslation();
  const [selectedView, setSelectedView] = useState<CatalogView>("areas");
  // Unified locale: drives both UI chrome (react-i18next) and catalog browse.
  const [locale, setLocale] = useState<CatalogLocaleId>(() =>
    resolveUiLocale(i18n.language) as CatalogLocaleId,
  );

  const handleLocaleChange = useCallback(
    async (next: CatalogLocaleId) => {
      if (next === locale) {
        return;
      }
      setLocale(next);
      try {
        await setI18nLanguage(i18n, "catalog-dev", next);
        await saveCatalogDevSettings({ language: next });
      } catch (error) {
        appLog.warn("catalog-dev-ui-i18n", "save.failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [i18n, locale],
  );

  const browseDomain = BROWSE_DOMAINS.some((view) => view.id === selectedView)
    ? (selectedView as CatalogDevBrowseDomainId)
    : null;

  const otherViews: { id: CatalogView; label: string }[] = [
    { id: "diagnostics", label: t("views.diagnostics") },
    { id: "pipeline", label: t("views.pipeline") },
  ];

  return (
    <div className="catalog-dev-app">
      <header className="catalog-dev-header">
        <div>
          <h1>{t("app.title")}</h1>
          <p>{t("app.subtitle")}</p>
        </div>
        <div className="catalog-dev-header-actions">
          <label className="catalog-dev-locale-picker">
            {t("language.label", { ns: "shared" })}
            <select
              value={locale}
              onChange={(event) =>
                void handleLocaleChange(event.target.value as CatalogLocaleId)
              }
            >
              {UI_LOCALES.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.nativeLabel}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main
        className={
          selectedView === "pipeline"
            ? "catalog-dev-main catalog-dev-main--pipeline"
            : "catalog-dev-main"
        }
      >
        <nav className="catalog-dev-rail" aria-label={t("app.railLabel")}>
          {BROWSE_DOMAINS.map((view) => (
            <button
              className={
                selectedView === view.id
                  ? "catalog-dev-rail-item catalog-dev-rail-item--selected"
                  : "catalog-dev-rail-item"
              }
              key={view.id}
              onClick={() => setSelectedView(view.id)}
              type="button"
            >
              {t(`browse.domain.${view.id}`)}
            </button>
          ))}
          {otherViews.map((view) => (
            <button
              className={
                selectedView === view.id
                  ? "catalog-dev-rail-item catalog-dev-rail-item--selected"
                  : "catalog-dev-rail-item"
              }
              key={view.id}
              onClick={() => setSelectedView(view.id)}
              type="button"
            >
              {view.label}
            </button>
          ))}
        </nav>

        {selectedView === "pipeline" ? (
          <section className="catalog-dev-detail-pane catalog-dev-detail-pane--pipeline">
            <PipelinePanel locale={locale} />
          </section>
        ) : selectedView === "diagnostics" ? (
          <section className="catalog-dev-detail-pane">
            <h2>{t("diagnostics.heading")}</h2>
            <dl className="catalog-dev-field-list">
              <div>
                <dt>{t("diagnostics.locale")}</dt>
                <dd>{locale}</dd>
              </div>
              <div>
                <dt>{t("diagnostics.pendingAreaIds")}</dt>
                <dd>{t("diagnostics.pendingAreaIdsHint")}</dd>
              </div>
              <div>
                <dt>{t("diagnostics.dataSource")}</dt>
                <dd>{t("diagnostics.dataSourceHint", { locale })}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <CatalogBrowser source="runtime" domain={browseDomain ?? "areas"} locale={locale} />
        )}
      </main>
    </div>
  );
}
