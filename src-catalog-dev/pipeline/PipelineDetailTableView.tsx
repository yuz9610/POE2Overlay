import { useState } from "react";
import type { PipelineDetailItem, PipelineDetailView } from "./pipelineDetailTypes";
import { PIPELINE_TABLE_PAGE_SIZES, usePipelineTableState, usePipelineTableStateForDiffChanges } from "./pipelineTableState";

const DOMAIN_LABELS: Record<string, string> = {
  areas: "區域",
  skills: "技能",
  "item-bases": "物品基底",
  modifiers: "詞綴",
  pipeline: "流程",
};

export function PipelineDetailTableView({
  view,
  onBack,
  onSaveLocale,
  saveBusyId,
}: {
  view: PipelineDetailView;
  onBack: () => void;
  onSaveLocale?: (item: PipelineDetailItem, value: string) => Promise<void>;
  saveBusyId?: string | null;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const showFixColumn = Boolean(view.allowLocaleEdit && onSaveLocale);
  const diffChanges = view.diffChanges ?? [];
  const useDiffSource = diffChanges.length > 0 || (view.items.length === 0 && view.diffChanges !== undefined);
  const itemTable = usePipelineTableState(view.items);
  const diffTable = usePipelineTableStateForDiffChanges(diffChanges);
  const table = useDiffSource ? diffTable : itemTable;
  const sourceCount = useDiffSource ? diffChanges.length : view.items.length;

  return (
    <section className="catalog-dev-pipeline-section catalog-dev-pipeline-detail-view">
      <div className="catalog-dev-pipeline-detail-header">
        <button type="button" className="catalog-dev-pipeline-back" onClick={onBack}>
          ← 返回
        </button>
        <h2>{view.title}</h2>
        <p className="catalog-dev-muted">
          共 {sourceCount} 筆
          {table.totalCount !== sourceCount ? ` · 篩選後 ${table.totalCount} 筆` : ""}
        </p>
      </div>

      {view.hint ? <p className="catalog-dev-muted">{view.hint}</p> : null}

      {sourceCount === 0 ? (
        <p className="catalog-dev-muted">{view.emptyMessage}</p>
      ) : (
        <>
          <div className="catalog-dev-pipeline-table-toolbar">
            <label className="catalog-dev-pipeline-table-search">
              <span className="catalog-dev-muted">搜尋</span>
              <input
                type="search"
                value={table.query}
                placeholder="記錄、訊息、代碼…"
                onChange={(event) => table.setQuery(event.target.value)}
              />
            </label>
            <label>
              <span className="catalog-dev-muted">範圍</span>
              <select
                value={table.domainFilter}
                onChange={(event) => table.setDomainFilter(event.target.value)}
              >
                <option value="">全部</option>
                {table.domainOptions.map((domain) => (
                  <option key={domain} value={domain}>
                    {DOMAIN_LABELS[domain] ?? domain}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="catalog-dev-muted">代碼</span>
              <select
                value={table.codeFilter}
                onChange={(event) => table.setCodeFilter(event.target.value)}
              >
                <option value="">全部</option>
                {table.codeOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
            {table.levelOptions.length > 1 ? (
              <label>
                <span className="catalog-dev-muted">級別</span>
                <select
                  value={table.levelFilter}
                  onChange={(event) => table.setLevelFilter(event.target.value)}
                >
                  <option value="">全部</option>
                  {table.levelOptions.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label>
              <span className="catalog-dev-muted">每頁</span>
              <select
                value={table.pageSize}
                onChange={(event) => table.setPageSize(Number(event.target.value))}
              >
                {PIPELINE_TABLE_PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {table.totalCount === 0 ? (
            <p className="catalog-dev-muted">沒有符合篩選條件的項目。</p>
          ) : (
            <>
              <div className="catalog-dev-pipeline-table-wrap">
                <table className="catalog-dev-pipeline-table">
                  <thead>
                    <tr>
                      <th>級別</th>
                      <th>範圍</th>
                      <th>代碼</th>
                      <th>記錄</th>
                      <th>訊息</th>
                      {table.showComparisonColumns ? (
                        <>
                          <th>之前</th>
                          <th>之後</th>
                        </>
                      ) : null}
                      <th>詳情</th>
                      {showFixColumn ? <th>手動修正</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {table.pageItems.map((item) => {
                      const draft = drafts[item.id] ?? "";
                      const canEdit = Boolean(showFixColumn && item.editable);
                      return (
                        <tr key={item.id}>
                          <td>{item.level || "—"}</td>
                          <td>{DOMAIN_LABELS[item.domain ?? ""] ?? item.domain ?? "—"}</td>
                          <td>
                            <code>{item.code || "—"}</code>
                          </td>
                          <td>
                            <code>{item.recordId || "—"}</code>
                          </td>
                          <td>{item.message}</td>
                          {table.showComparisonColumns ? (
                            <>
                              <td className="catalog-dev-pipeline-table-compare">
                                {item.before ? <code>{item.before}</code> : "—"}
                              </td>
                              <td className="catalog-dev-pipeline-table-compare">
                                {item.after ? <code>{item.after}</code> : "—"}
                              </td>
                            </>
                          ) : null}
                          <td className="catalog-dev-pipeline-table-detail">
                            {item.url ? (
                              <>
                                <a href={item.url} target="_blank" rel="noreferrer">
                                  {item.url}
                                </a>
                                {item.detail ? <br /> : null}
                              </>
                            ) : null}
                            {item.detail ? <code>{item.detail}</code> : null}
                            {!item.url && !item.detail ? "—" : null}
                          </td>
                          {showFixColumn ? (
                            <td>
                              {canEdit ? (
                                <div className="catalog-dev-pipeline-locale-edit-row">
                                  <input
                                    type="text"
                                    value={draft}
                                    placeholder={`${item.editable?.locale} ${item.editable?.field}`}
                                    onChange={(event) =>
                                      setDrafts((current) => ({
                                        ...current,
                                        [item.id]: event.target.value,
                                      }))
                                    }
                                  />
                                  <button
                                    type="button"
                                    disabled={!draft.trim() || saveBusyId === item.id}
                                    onClick={() => void onSaveLocale?.(item, draft.trim())}
                                  >
                                    {saveBusyId === item.id ? "儲存中…" : "儲存"}
                                  </button>
                                </div>
                              ) : (
                                <span className="catalog-dev-muted">—</span>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="catalog-dev-pipeline-table-pagination">
                <button
                  type="button"
                  disabled={table.page <= 1}
                  onClick={() => table.setPage(table.page - 1)}
                >
                  上一頁
                </button>
                <span className="catalog-dev-muted">
                  第 {table.page} / {table.totalPages} 頁
                </span>
                <button
                  type="button"
                  disabled={table.page >= table.totalPages}
                  onClick={() => table.setPage(table.page + 1)}
                >
                  下一頁
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
