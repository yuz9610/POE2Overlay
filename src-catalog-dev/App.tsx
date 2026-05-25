import { useEffect, useMemo, useState } from "react";
import {
  loadCatalogDevBrowseDetail,
  loadCatalogDevBrowseSummary,
} from "../src/api/tauri";
import { appLog } from "../src/shared/appLog";
import type {
  CatalogDevBrowseDetail,
  CatalogDevBrowseDomainId,
  CatalogDevBrowseEntry,
  CatalogLocaleId,
} from "../src/types";
import { CatalogBrowseList } from "./browse/CatalogBrowseList";
import { CatalogEntryInspector } from "./browse/CatalogEntryInspector";
import { PipelinePanel } from "./pipeline/PipelinePanel";

type CatalogView = CatalogDevBrowseDomainId | "pipeline" | "diagnostics";

const BROWSE_VIEWS: { id: CatalogDevBrowseDomainId; label: string }[] = [
  { id: "areas", label: "區域" },
  { id: "skills", label: "技能" },
  { id: "item-bases", label: "物品基底" },
  { id: "modifiers", label: "詞綴" },
];

const OTHER_VIEWS: { id: CatalogView; label: string }[] = [
  { id: "diagnostics", label: "診斷" },
  { id: "pipeline", label: "資料管理" },
];

const LOCALE_OPTIONS: CatalogLocaleId[] = ["zh-TW", "zh-CN", "en"];

type BrowseState =
  | { kind: "loading" }
  | { kind: "ready"; entries: CatalogDevBrowseEntry[] }
  | { kind: "error"; message: string };

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase();
}

export default function App() {
  const [selectedView, setSelectedView] = useState<CatalogView>("areas");
  const [locale, setLocale] = useState<CatalogLocaleId>("zh-TW");
  const [browseState, setBrowseState] = useState<BrowseState>({ kind: "loading" });
  const [selectedEntry, setSelectedEntry] = useState<CatalogDevBrowseEntry | null>(null);
  const [detail, setDetail] = useState<CatalogDevBrowseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [query, setQuery] = useState("");

  const browseDomain = BROWSE_VIEWS.some((view) => view.id === selectedView)
    ? (selectedView as CatalogDevBrowseDomainId)
    : null;

  const loadBrowse = async (domain: CatalogDevBrowseDomainId, nextLocale: CatalogLocaleId) => {
    setBrowseState({ kind: "loading" });
    appLog.info("catalog-dev-ui-app", "browse.load.begin", { domain, locale: nextLocale });
    try {
      const summary = await loadCatalogDevBrowseSummary({ domain, locale: nextLocale });
      setBrowseState({ kind: "ready", entries: summary.entries });
      setSelectedEntry((current) => {
        if (current && summary.entries.some((entry) => entry.id === current.id)) {
          return current;
        }
        return summary.entries[0] ?? null;
      });
      appLog.info("catalog-dev-ui-app", "browse.load.ready", {
        domain,
        count: summary.entries.length,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setBrowseState({ kind: "error", message });
      setSelectedEntry(null);
      appLog.warn("catalog-dev-ui-app", "browse.load.failed", { domain, message });
    }
  };

  useEffect(() => {
    if (!browseDomain) {
      return;
    }
    void loadBrowse(browseDomain, locale);
  }, [browseDomain, locale]);

  useEffect(() => {
    if (!browseDomain || !selectedEntry) {
      setDetail(null);
      setDetailError("");
      return;
    }

    let cancelled = false;
    setDetailLoading(true);
    setDetailError("");
    void loadCatalogDevBrowseDetail({
      domain: browseDomain,
      locale,
      entryId: selectedEntry.id,
      sectionId: selectedEntry.sectionId,
    })
      .then((nextDetail) => {
        if (cancelled) {
          return;
        }
        setDetail(nextDetail);
        appLog.debug("catalog-dev-ui-app", "browse.detail.ready", {
          domain: browseDomain,
          entryId: selectedEntry.id,
        });
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        setDetail(null);
        setDetailError(message);
        appLog.warn("catalog-dev-ui-app", "browse.detail.failed", {
          domain: browseDomain,
          entryId: selectedEntry.id,
          message,
        });
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [browseDomain, locale, selectedEntry]);

  const entries = browseState.kind === "ready" ? browseState.entries : [];
  const filteredEntries = useMemo(() => {
    const needle = normalizeSearch(query);
    if (!needle) {
      return entries;
    }
    return entries.filter((entry) =>
      `${entry.displayName} ${entry.sectionLabel ?? ""} ${entry.id} ${entry.subtitle ?? ""}`
        .toLocaleLowerCase()
        .includes(needle),
    );
  }, [entries, query]);

  const pendingCount = entries.filter((entry) => entry.pending).length;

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
              {LOCALE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          {browseDomain ? (
            <button
              type="button"
              onClick={() => void loadBrowse(browseDomain, locale)}
            >
              Refresh
            </button>
          ) : null}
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
          {BROWSE_VIEWS.map((view) => (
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
            <PipelinePanel />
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
                <dd>{pendingCount}</dd>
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
          <>
            <aside className="catalog-dev-list-pane">
              <div className="catalog-dev-search">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter id or display name"
                />
              </div>
              {browseState.kind === "loading" ? (
                <p className="catalog-dev-muted">Loading catalog…</p>
              ) : browseState.kind === "error" ? (
                <p className="catalog-dev-error">{browseState.message}</p>
              ) : (
                <CatalogBrowseList
                  entries={filteredEntries}
                  selectedId={selectedEntry?.id ?? ""}
                  onSelect={(entry) => {
                    setSelectedEntry(entry);
                    appLog.debug("catalog-dev-ui-list", "entry.select", {
                      domain: browseDomain,
                      id: entry.id,
                      pending: entry.pending,
                    });
                  }}
                />
              )}
            </aside>

            <section className="catalog-dev-detail-pane">
              <CatalogEntryInspector
                detail={detail}
                loading={detailLoading}
                error={detailError}
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
