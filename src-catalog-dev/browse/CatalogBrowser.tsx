import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  loadCatalogDevBrowseDetail,
  loadCatalogDevBrowseSummary,
} from "../../src/api/tauri";
import type {
  CatalogDevBrowseDetail,
  CatalogDevBrowseDomainId,
  CatalogDevBrowseEntry,
  CatalogDevBrowseSource,
  CatalogLocaleId,
} from "../../src/types";
import { CatalogBrowseList } from "./CatalogBrowseList";
import { CatalogEntryInspector } from "./CatalogEntryInspector";

export const BROWSE_DOMAINS: { id: CatalogDevBrowseDomainId }[] = [
  { id: "areas" },
  { id: "skills" },
  { id: "item-bases" },
  { id: "modifiers" },
];

export const BROWSE_LOCALES: CatalogLocaleId[] = ["zh-TW", "zh-CN", "en"];

type BrowserState =
  | { kind: "loading" }
  | { kind: "ready"; entries: CatalogDevBrowseEntry[]; dbPath: string }
  | { kind: "error"; message: string };

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase();
}

interface Props {
  source: CatalogDevBrowseSource;
  domain: CatalogDevBrowseDomainId;
  locale: CatalogLocaleId;
  onDomainChange?: (domain: CatalogDevBrowseDomainId) => void;
  onLocaleChange?: (locale: CatalogLocaleId) => void;
  embedded?: boolean;
}

export function CatalogBrowser({
  source,
  domain,
  locale,
  onDomainChange,
  onLocaleChange,
  embedded = false,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [state, setState] = useState<BrowserState>({ kind: "loading" });
  const [selectedEntry, setSelectedEntry] = useState<CatalogDevBrowseEntry | null>(null);
  const [detail, setDetail] = useState<CatalogDevBrowseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const loadSummary = async () => {
    setState({ kind: "loading" });
    try {
      const summary = await loadCatalogDevBrowseSummary({ domain, locale, source });
      setState({ kind: "ready", entries: summary.entries, dbPath: summary.dbPath });
      setSelectedEntry((current) =>
        current && summary.entries.some((entry) => entry.id === current.id)
          ? current
          : summary.entries[0] ?? null,
      );
    } catch (error) {
      setState({ kind: "error", message: error instanceof Error ? error.message : String(error) });
      setSelectedEntry(null);
      setDetail(null);
    }
  };

  useEffect(() => {
    void loadSummary();
  }, [source, domain, locale]);

  useEffect(() => {
    if (!selectedEntry) {
      setDetail(null);
      setDetailError("");
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError("");
    void loadCatalogDevBrowseDetail({
      domain,
      locale,
      entryId: selectedEntry.id,
      sectionId: selectedEntry.sectionId,
      source,
    })
      .then((nextDetail) => {
        if (!cancelled) {
          setDetail(nextDetail);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setDetail(null);
          setDetailError(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [source, domain, locale, selectedEntry]);

  const entries = state.kind === "ready" ? state.entries : [];
  const filteredEntries = useMemo(() => {
    const needle = normalizeSearch(query);
    if (!needle) {
      return entries;
    }
    return entries.filter((entry) =>
      [
        entry.displayName,
        entry.sectionLabel ?? "",
        ...(entry.groupPath ?? []),
        entry.id,
        entry.subtitle ?? "",
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle),
    );
  }, [entries, query]);

  const toolbar = (onDomainChange || onLocaleChange) && (
    <div className="catalog-dev-candidate-browser-toolbar">
      {onDomainChange && (
        <div
          className="catalog-dev-segmented"
          role="tablist"
          aria-label={t("browse.domainAriaLabel")}
        >
          {BROWSE_DOMAINS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={domain === option.id ? "is-active" : ""}
              onClick={() => onDomainChange(option.id)}
            >
              {t(`browse.domain.${option.id}`)}
            </button>
          ))}
        </div>
      )}
      {onLocaleChange && (
        <label>
          {t("app.localeLabel")}
          <select
            value={locale}
            onChange={(event) => onLocaleChange(event.target.value as CatalogLocaleId)}
          >
            {BROWSE_LOCALES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
  const meta = (
    <div className="catalog-dev-candidate-browser-meta">
      <span>{t("browse.entryCount", { count: entries.length })}</span>
      <code>{state.kind === "ready" ? state.dbPath : source}</code>
    </div>
  );
  const content = (
    <div className={embedded ? "catalog-dev-candidate-browser-grid" : "catalog-dev-browser-grid"}>
      <aside
        className={
          embedded
            ? "catalog-dev-list-pane catalog-dev-list-pane--embedded"
            : "catalog-dev-list-pane"
        }
      >
        <div className="catalog-dev-search">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("browse.filterPlaceholder")}
          />
        </div>
        {state.kind === "loading" ? (
          <p className="catalog-dev-muted">{t("browse.loading")}</p>
        ) : state.kind === "error" ? (
          <p className="catalog-dev-error">{state.message}</p>
        ) : (
          <CatalogBrowseList
            entries={filteredEntries}
            selectedId={selectedEntry?.id ?? ""}
            onSelect={setSelectedEntry}
          />
        )}
      </aside>
      <section
        className={
          embedded
            ? "catalog-dev-detail-pane catalog-dev-detail-pane--embedded"
            : "catalog-dev-detail-pane"
        }
      >
        <CatalogEntryInspector detail={detail} loading={detailLoading} error={detailError} />
      </section>
    </div>
  );

  if (!embedded) {
    return content;
  }

  return (
    <section className="catalog-dev-candidate-browser">
      {toolbar}
      {meta}
      {content}
    </section>
  );
}
