import { useEffect, useMemo, useState } from "react";
import { loadAreasCatalogSummary } from "../src/api/tauri";
import { appLog } from "../src/shared/appLog";
import type { AreaCatalogEntrySummary } from "../src/types";
import { AreaMapInspector } from "./areas/AreaMapInspector";
import { AreasSectionMapList } from "./areas/AreasSectionMapList";
import { buildAreaSections, type AreaSectionNode } from "./areas/areasSections";

import { PipelinePanel } from "./pipeline/PipelinePanel";

type CatalogView = "areas" | "pipeline" | "gems" | "modifiers" | "diagnostics";

const CATALOG_VIEWS: { id: CatalogView; label: string }[] = [
  { id: "areas", label: "區域" },
  { id: "gems", label: "技能" },
  { id: "modifiers", label: "詞綴" },
  { id: "diagnostics", label: "診斷" },
  { id: "pipeline", label: "資料管線" },
];

const VIEW_LABELS = Object.fromEntries(CATALOG_VIEWS.map((view) => [view.id, view.label]));

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; areas: AreaCatalogEntrySummary[] }
  | { kind: "error"; message: string };

function normalizeSearch(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function firstArea(sections: AreaSectionNode[]) {
  return sections[0]?.maps[0] ?? null;
}

export default function App() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [selectedView, setSelectedView] = useState<CatalogView>("areas");
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");

  const load = async () => {
    setState({ kind: "loading" });
    appLog.info("catalog-dev-ui-app", "areas.load.begin");
    try {
      const summary = await loadAreasCatalogSummary();
      setState({ kind: "ready", areas: summary.areas });
      appLog.info("catalog-dev-ui-app", "areas.load.ready", {
        count: summary.areas.length,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setState({ kind: "error", message });
      appLog.warn("catalog-dev-ui-app", "areas.load.failed", { message });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const areas = state.kind === "ready" ? state.areas : [];
  const sections = useMemo(() => buildAreaSections(areas), [areas]);
  const filteredSections = useMemo(() => {
    const needle = normalizeSearch(query);
    if (!needle) {
      return sections;
    }

    return sections
      .map((section) => ({
        ...section,
        maps: section.maps.filter((map) =>
          `${map.name} ${map.section}`.toLocaleLowerCase().includes(needle),
        ),
      }))
      .filter((section) => section.maps.length > 0);
  }, [query, sections]);

  const sectionMaps = filteredSections.flatMap((section) => section.maps);
  const selectedArea =
    sectionMaps.find((area) => area.id === selectedId) ?? firstArea(filteredSections);

  useEffect(() => {
    const first = firstArea(filteredSections);
    if (!selectedId && first) {
      setSelectedId(first.id);
    }
  }, [filteredSections, selectedId]);

  return (
    <div className="catalog-dev-app">
      <header className="catalog-dev-header">
        <div>
          <h1>PoE2 Catalog Dev</h1>
          <p>Catalog maintenance console</p>
        </div>
        <button type="button" onClick={() => void load()}>
          Refresh
        </button>
      </header>

      <main
        className={
          selectedView === "pipeline"
            ? "catalog-dev-main catalog-dev-main--pipeline"
            : "catalog-dev-main"
        }
      >
        <nav className="catalog-dev-rail" aria-label="Catalog resources">
          {CATALOG_VIEWS.map((view) => (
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
        ) : (
          <>
        <aside className="catalog-dev-list-pane">
          {selectedView === "areas" ? (
            <>
              <div className="catalog-dev-search">
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter map or section"
                />
              </div>
              {state.kind === "loading" ? (
                <p className="catalog-dev-muted">Loading catalog...</p>
              ) : state.kind === "error" ? (
                <p className="catalog-dev-error">{state.message}</p>
              ) : (
                <AreasSectionMapList
                  sections={filteredSections}
                  selectedId={selectedArea?.id ?? ""}
                  onSelect={(area) => {
                    setSelectedId(area.id);
                    appLog.debug("catalog-dev-ui-list", "area.select", {
                      name: area.name,
                      section: area.section,
                      isTown: area.isTown,
                      order: area.order,
                    });
                  }}
                />
              )}
            </>
          ) : (
            <div className="catalog-dev-placeholder">
              <h2>{VIEW_LABELS[selectedView] ?? selectedView}</h2>
              <p>Phase 2 占位</p>
            </div>
          )}
        </aside>

        <section className="catalog-dev-detail-pane">
          {selectedView === "areas" ? (
            selectedArea ? (
              <AreaMapInspector area={selectedArea} areas={areas} />
            ) : (
              <p className="catalog-dev-muted">Select a map entry to inspect catalog fields.</p>
            )
          ) : (
            <div className="catalog-dev-placeholder">
              <h2>{VIEW_LABELS[selectedView] ?? selectedView}</h2>
              <p>Phase 2 占位</p>
            </div>
          )}
        </section>
          </>
        )}
      </main>
    </div>
  );
}
