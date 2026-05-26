import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PipelineDetailItem, PipelineDetailView } from "./pipelineDetailTypes";
import { PIPELINE_TABLE_PAGE_SIZES, usePipelineTableState, usePipelineTableStateForDiffChanges } from "./pipelineTableState";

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
  const { t } = useTranslation();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const showFixColumn = Boolean(view.allowLocaleEdit && onSaveLocale);
  const diffChanges = view.diffChanges ?? [];
  const useDiffSource = diffChanges.length > 0 || (view.items.length === 0 && view.diffChanges !== undefined);
  const itemTable = usePipelineTableState(view.items);
  const diffTable = usePipelineTableStateForDiffChanges(diffChanges);
  const table = useDiffSource ? diffTable : itemTable;
  const sourceCount = useDiffSource ? diffChanges.length : view.items.length;

  const domainLabel = (key: string | undefined) => {
    if (!key) {
      return t("pipeline.valueDash");
    }
    return t(`pipeline.domain.${key}`, key);
  };

  return (
    <section className="catalog-dev-pipeline-section catalog-dev-pipeline-detail-view">
      <div className="catalog-dev-pipeline-detail-header">
        <button type="button" className="catalog-dev-pipeline-back" onClick={onBack}>
          {t("detailTable.back")}
        </button>
        <h2>{view.title}</h2>
        <p className="catalog-dev-muted">
          {t("detailTable.summaryTotal", { count: sourceCount })}
          {table.totalCount !== sourceCount
            ? t("detailTable.summaryFiltered", { count: table.totalCount })
            : ""}
        </p>
      </div>

      {view.hint ? <p className="catalog-dev-muted">{view.hint}</p> : null}

      {sourceCount === 0 ? (
        <p className="catalog-dev-muted">{view.emptyMessage}</p>
      ) : (
        <>
          <div className="catalog-dev-pipeline-table-toolbar">
            <label className="catalog-dev-pipeline-table-search">
              <span className="catalog-dev-muted">{t("detailTable.search")}</span>
              <input
                type="search"
                value={table.query}
                placeholder={t("detailTable.searchPlaceholder")}
                onChange={(event) => table.setQuery(event.target.value)}
              />
            </label>
            <label>
              <span className="catalog-dev-muted">{t("detailTable.domainLabel")}</span>
              <select
                value={table.domainFilter}
                onChange={(event) => table.setDomainFilter(event.target.value)}
              >
                <option value="">{t("detailTable.allOption")}</option>
                {table.domainOptions.map((domain) => (
                  <option key={domain} value={domain}>
                    {domainLabel(domain)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="catalog-dev-muted">{t("detailTable.codeLabel")}</span>
              <select
                value={table.codeFilter}
                onChange={(event) => table.setCodeFilter(event.target.value)}
              >
                <option value="">{t("detailTable.allOption")}</option>
                {table.codeOptions.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </label>
            {table.levelOptions.length > 1 ? (
              <label>
                <span className="catalog-dev-muted">{t("detailTable.levelLabel")}</span>
                <select
                  value={table.levelFilter}
                  onChange={(event) => table.setLevelFilter(event.target.value)}
                >
                  <option value="">{t("detailTable.allOption")}</option>
                  {table.levelOptions.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label>
              <span className="catalog-dev-muted">{t("detailTable.pageSizeLabel")}</span>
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
            <p className="catalog-dev-muted">{t("detailTable.noResults")}</p>
          ) : (
            <>
              <div className="catalog-dev-pipeline-table-wrap">
                <table className="catalog-dev-pipeline-table">
                  <thead>
                    <tr>
                      <th>{t("detailTable.columns.level")}</th>
                      <th>{t("detailTable.columns.domain")}</th>
                      <th>{t("detailTable.columns.code")}</th>
                      <th>{t("detailTable.columns.record")}</th>
                      <th>{t("detailTable.columns.message")}</th>
                      {table.showComparisonColumns ? (
                        <>
                          <th>{t("detailTable.columns.before")}</th>
                          <th>{t("detailTable.columns.after")}</th>
                        </>
                      ) : null}
                      <th>{t("detailTable.columns.detail")}</th>
                      {showFixColumn ? <th>{t("detailTable.columns.manualFix")}</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {table.pageItems.map((item) => {
                      const draft = drafts[item.id] ?? "";
                      const canEdit = Boolean(showFixColumn && item.editable);
                      return (
                        <tr key={item.id}>
                          <td>{item.level || t("pipeline.valueDash")}</td>
                          <td>{domainLabel(item.domain ?? "")}</td>
                          <td>
                            <code>{item.code || t("pipeline.valueDash")}</code>
                          </td>
                          <td>
                            <code>{item.recordId || t("pipeline.valueDash")}</code>
                          </td>
                          <td>{item.message}</td>
                          {table.showComparisonColumns ? (
                            <>
                              <td className="catalog-dev-pipeline-table-compare">
                                {item.before ? <code>{item.before}</code> : t("pipeline.valueDash")}
                              </td>
                              <td className="catalog-dev-pipeline-table-compare">
                                {item.after ? <code>{item.after}</code> : t("pipeline.valueDash")}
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
                            {!item.url && !item.detail ? t("pipeline.valueDash") : null}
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
                                    {saveBusyId === item.id
                                      ? t("detailTable.saveBusy")
                                      : t("detailTable.save")}
                                  </button>
                                </div>
                              ) : (
                                <span className="catalog-dev-muted">{t("pipeline.valueDash")}</span>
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
                  {t("detailTable.pagination.prev")}
                </button>
                <span className="catalog-dev-muted">
                  {t("detailTable.pagination.counter", {
                    page: table.page,
                    totalPages: table.totalPages,
                  })}
                </span>
                <button
                  type="button"
                  disabled={table.page >= table.totalPages}
                  onClick={() => table.setPage(table.page + 1)}
                >
                  {t("detailTable.pagination.next")}
                </button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
