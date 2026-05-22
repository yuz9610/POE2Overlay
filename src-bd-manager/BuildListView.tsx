import type { BuildListItem } from "./useBuildList";
import { BUILD_STATE_LABELS } from "./buildStateLabels";

interface BuildListViewProps {
  items: BuildListItem[];
  listError: string | null;
  loading: boolean;
  onReload: () => void;
  onSelect: (fileName: string) => void;
}

function formatCharacter(item: BuildListItem): string {
  if (item.status !== "ok" || !item.info?.character) {
    return "—";
  }

  const parts = [
    ...item.info.character.classes,
    ...item.info.character.ascendancies,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" / ") : "—";
}

function formatSource(item: BuildListItem): string {
  if (item.status !== "ok" || !item.info?.source) {
    return "—";
  }

  const { site, author } = item.info.source;
  if (site && author) {
    return `${site} · ${author}`;
  }
  return site || author || "—";
}

function formatMeta(item: BuildListItem): string {
  if (item.status !== "ok" || !item.info) {
    return "—";
  }

  const parts = [item.info.language, item.info.gameVersion].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

export default function BuildListView({
  items,
  listError,
  loading,
  onReload,
  onSelect,
}: BuildListViewProps) {
  const hasItems = items.length > 0;
  const showEmpty = !loading && !listError && !hasItems;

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
        <button
          type="button"
          className="bd-build-list-reload"
          onClick={onReload}
          disabled={loading}
        >
          重新整理
        </button>
      </div>

      {listError && <p className="bd-manager-error">{listError}</p>}

      {showEmpty && (
        <div className="bd-build-empty">
          <p>
            <strong>{BUILD_STATE_LABELS.noBuildsInData}</strong>
          </p>
          <p>
            <code>data/build/</code> 目錄中尚無 build JSON，或僅有示範用檔案。
          </p>
          <p>新增 build 檔案後按「重新整理」即可在此瀏覽。</p>
        </div>
      )}

      {hasItems && (
        <div className="bd-build-list-scroll">
          <table className="bd-build-list">
            <thead>
              <tr>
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
                  key={item.fileName}
                  className={[
                    item.status === "error" ? "bd-build-row--error" : undefined,
                    "bd-build-row--clickable",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => onSelect(item.fileName)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(item.fileName);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                >
                  <td className="bd-build-cell-name">
                    {item.status === "ok" && item.info
                      ? item.info.name
                      : "—"}
                  </td>
                  <td>
                    <code>{item.fileName}</code>
                  </td>
                  <td>{formatCharacter(item)}</td>
                  <td>
                    {item.status === "ok" && item.info && item.info.tags.length > 0 ? (
                      <div className="bd-build-tags">
                        {item.info.tags.map((tag) => (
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
