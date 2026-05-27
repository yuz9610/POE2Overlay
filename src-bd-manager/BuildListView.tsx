import { useState } from "react";
import { useTranslation } from "react-i18next";
import { pickAndImportBuildJson } from "../src/api/tauri";
import type { BuildListItem, BuildListSelection } from "./useBuildList";
import { appLog } from "../src/shared/appLog";

interface BuildListViewProps {
  items: BuildListItem[];
  listError: string | null;
  loading: boolean;
  onReload: () => void;
  onSelect: (selection: BuildListSelection) => void;
  onImported?: (selection: BuildListSelection) => void;
}

function formatCharacter(item: BuildListItem): string {
  const character =
    item.kind === "published" ? item.info?.character : item.draft?.character;
  if (item.status !== "ok" || !character) {
    return "—";
  }

  const parts = [...character.classes, ...character.ascendancies].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : "—";
}

function formatSource(item: BuildListItem): string {
  const source =
    item.kind === "published" ? item.info?.source : item.draft?.source;
  if (item.status !== "ok" || !source) {
    return "—";
  }

  const { site, author } = source;
  if (site && author) {
    return `${site} · ${author}`;
  }
  return site || author || "—";
}

function formatMeta(item: BuildListItem): string {
  if (item.status !== "ok") {
    return "—";
  }

  if (item.kind === "published" && item.info) {
    const parts = [item.info.language, item.info.gameVersion].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : "—";
  }

  if (item.kind === "draft" && item.draft) {
    const parts = [item.draft.language, item.draft.gameVersion].filter(Boolean);
    return parts.length > 0 ? parts.join(" · ") : "—";
  }

  return "—";
}

function displayName(item: BuildListItem): string {
  if (item.status !== "ok") {
    return "—";
  }
  if (item.kind === "published") {
    return item.info?.name ?? "—";
  }
  return item.draft?.name ?? "—";
}

function displayTags(item: BuildListItem): string[] {
  if (item.status !== "ok") {
    return [];
  }
  if (item.kind === "published") {
    return item.info?.tags ?? [];
  }
  return item.draft?.tags ?? [];
}

export default function BuildListView({
  items,
  listError,
  loading,
  onReload,
  onSelect,
  onImported,
}: BuildListViewProps) {
  const { t } = useTranslation();
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const hasItems = items.length > 0;
  const showEmpty = !loading && !listError && !hasItems;

  const handleImport = async () => {
    setImporting(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const result = await pickAndImportBuildJson();
      if (!result) {
        return;
      }
      appLog.info("bd-ui-list", "import.ok", {
        kind: result.kind,
        file: result.fileName,
        savedPath: result.savedPath,
        ...(result.stats ?? {}),
      });
      if (result.stats?.warnings?.length) {
        for (const warning of result.stats.warnings) {
          appLog.warn("bd-ui-list", "import.warning", {
            file: result.fileName,
            warning,
          });
        }
      }
      setImportSuccess(
        result.kind === "draft"
          ? t("list.importSuccessDraft", { path: result.savedPath })
          : t("list.importSuccessPublished", { path: result.savedPath }),
      );
      onReload();
      onImported?.({ fileName: result.fileName, kind: result.kind });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setImportError(message);
      appLog.warn("bd-ui-list", "import.failed", { error: message });
    } finally {
      setImporting(false);
    }
  };

  return (
    <section className="bd-build-list-section">
      <div className="bd-build-list-toolbar">
        <p className="bd-build-list-summary">
          {loading
            ? t("list.loading")
            : listError
              ? t("list.listLoadFailed")
              : showEmpty
                ? t("state.noBuildsInData")
                : t("list.summaryCount", { count: items.length })}
        </p>
        <div className="bd-build-list-actions">
          <button
            type="button"
            className="bd-btn-primary"
            disabled={loading || importing}
            onClick={() => void handleImport()}
          >
            {importing ? t("list.importing") : t("list.importLabel")}
          </button>
          <button
            type="button"
            className="bd-build-list-reload"
            onClick={onReload}
            disabled={loading || importing}
          >
            {t("list.reload")}
          </button>
        </div>
      </div>

      {importSuccess && (
        <p className="bd-build-list-import-success">{importSuccess}</p>
      )}
      {importError && <p className="bd-manager-error">{importError}</p>}
      {listError && <p className="bd-manager-error">{listError}</p>}

      {showEmpty && (
        <div className="bd-build-empty">
          <p>
            <strong>{t("state.noBuildsInData")}</strong>
          </p>
          <p>{t("list.emptyHint")}</p>
        </div>
      )}

      {hasItems && (
        <div className="bd-build-list-scroll">
          <table className="bd-build-list">
            <thead>
              <tr>
                <th>{t("list.columns.type")}</th>
                <th>{t("list.columns.name")}</th>
                <th>{t("list.columns.file")}</th>
                <th>{t("list.columns.character")}</th>
                <th>{t("list.columns.tags")}</th>
                <th>{t("list.columns.source")}</th>
                <th>{t("list.columns.meta")}</th>
                <th>{t("list.columns.status")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr
                  key={`${item.kind}-${item.fileName}`}
                  className={[
                    item.status === "error" ? "bd-build-row--error" : undefined,
                    "bd-build-row--clickable",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() =>
                    onSelect({ fileName: item.fileName, kind: item.kind })
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect({ fileName: item.fileName, kind: item.kind });
                    }
                  }}
                  tabIndex={0}
                  role="button"
                >
                  <td>
                    <span
                      className={
                        item.kind === "draft"
                          ? "bd-build-badge bd-build-badge--draft"
                          : "bd-build-badge bd-build-badge--ok"
                      }
                    >
                      {item.kind === "draft"
                        ? t("list.badge.draft")
                        : t("list.badge.published")}
                    </span>
                  </td>
                  <td className="bd-build-cell-name">{displayName(item)}</td>
                  <td>
                    <code>{item.fileName}</code>
                  </td>
                  <td>{formatCharacter(item)}</td>
                  <td>
                    {displayTags(item).length > 0 ? (
                      <div className="bd-build-tags">
                        {displayTags(item).map((tag) => (
                          <span key={tag} className="bd-build-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{formatSource(item)}</td>
                  <td>{formatMeta(item)}</td>
                  <td>
                    {item.status === "loading" && (
                      <span className="bd-build-badge bd-build-badge--loading">
                        {t("list.badge.loading")}
                      </span>
                    )}
                    {item.status === "ok" && (
                      <span className="bd-build-badge bd-build-badge--ok">
                        {t("list.badge.ok")}
                      </span>
                    )}
                    {item.status === "error" && (
                      <span
                        className="bd-build-badge bd-build-badge--error"
                        title={item.errorMessage}
                      >
                        {t("state.listItemLoadFailed")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
