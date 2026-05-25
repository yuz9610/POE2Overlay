import { useState } from "react";
import type { CatalogDevBrowseDomainId, CatalogLocaleId } from "../src/types";
import { BROWSE_DOMAINS, BROWSE_LOCALES, CatalogBrowser } from "./browse/CatalogBrowser";
import { PipelinePanel } from "./pipeline/PipelinePanel";

type CatalogView = CatalogDevBrowseDomainId | "pipeline" | "diagnostics";

const OTHER_VIEWS: { id: CatalogView; label: string }[] = [
  { id: "diagnostics", label: "診斷" },
  { id: "pipeline", label: "資料管理" },
];

export default function App() {
  const [selectedView, setSelectedView] = useState<CatalogView>("areas");
  const [locale, setLocale] = useState<CatalogLocaleId>("zh-TW");

  const browseDomain = BROWSE_DOMAINS.some((view) => view.id === selectedView)
    ? (selectedView as CatalogDevBrowseDomainId)
    : null;

  return (
    <div className="catalog-dev-app">
      <header className="catalog-dev-header">
        <div>
          <h1>PoE2 Catalog Dev</h1>
          <p>Pipeline catalog.db browser (new schema)</p>
        </div>
        <div className="catalog-dev-header-actions">
          <label className="catalog-dev-locale-picker">
            Locale
            <select
              value={locale}
              onChange={(event) => setLocale(event.target.value as CatalogLocaleId)}
            >
              {BROWSE_LOCALES.map((option) => (
                <option key={option} value={option}>
                  {option}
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
        <nav className="catalog-dev-rail" aria-label="Catalog resources">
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
              {view.label}
            </button>
          ))}
          {OTHER_VIEWS.map((view) => (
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
            <h2>診斷</h2>
            <dl className="catalog-dev-field-list">
              <div>
                <dt>Locale</dt>
                <dd>{locale}</dd>
              </div>
              <div>
                <dt>Pending area ids</dt>
                <dd>Use the area browser for pending id markers.</dd>
              </div>
              <div>
                <dt>Data source</dt>
                <dd>
                  areas: <code>areasInfo_{locale}.json</code> + optional normalized
                  map-records; skills/bases/modifiers: <code>catalog.db</code> +
                  catalog_localized_text
                </dd>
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
