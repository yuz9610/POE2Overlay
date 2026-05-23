import { useState } from "react";
import { pickAndImportBuildJson } from "../src/api/tauri";
import type { BuildListItem, BuildListSelection } from "./useBuildList";
import { BUILD_STATE_LABELS } from "./buildStateLabels";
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
      });
      setImportSuccess(
        result.kind === "draft"
          ? `已匯入 draft，儲存至 ${result.savedPath}`
          : `已匯入 published build，儲存至 ${result.savedPath}`,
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
            ? "正在載入 build 列表…"
            : listError
              ? "無法讀取 build 目錄"
              : showEmpty
                ? BUILD_STATE_LABELS.noBuildsInData
                : `共 ${items.length} 個 build`}
        </p>
        <div className="bd-build-list-actions">
          <button
            type="button"
            className="bd-btn-primary"
            disabled={loading || importing}
            onClick={() => void handleImport()}
          >
            {importing ? "匯入中…" : "Import"}
          </button>
          <button
            type="button"
            className="bd-build-list-reload"
            onClick={onReload}
            disabled={loading || importing}
          >
            重新整理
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
            <strong>{BUILD_STATE_LABELS.noBuildsInData}</strong>
          </p>
          <p>點 Import 匯入 AI 產出的 draft JSON，或將 published build 放入目錄後重新整理。</p>
        </div>
      )}

      {hasItems && (
        <div className="bd-build-list-scroll">
          <table className="bd-build-list">
            <thead>
              <tr>
                <th>類型</th>
                <th>名稱</th>
                <th>檔名</th>
                <th>職業</th>
                <th>標籤</th>
                <th>來源</th>
                <th>語言／版本</th>
                <th>狀態</th>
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
                      {item.kind === "draft" ? "Draft" : "Published"}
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
                        載入中…
                      </span>
                    )}
                    {item.status === "ok" && (
                      <span className="bd-build-badge bd-build-badge--ok">正常</span>
                    )}
                    {item.status === "error" && (
                      <span
                        className="bd-build-badge bd-build-badge--error"
                        title={item.errorMessage}
                      >
                        {BUILD_STATE_LABELS.listItemLoadFailed}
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
