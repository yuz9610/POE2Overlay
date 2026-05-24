import { useEffect, useMemo, useState } from "react";
import type { CatalogDiffChange } from "../../src/types";
import type { PipelineDetailItem } from "./pipelineDetailTypes";
import { diffDetailItems } from "./pipelineIssueHelpers";

export const PIPELINE_TABLE_PAGE_SIZES = [25, 50, 100, 250, 500] as const;

export type PipelineTableState = {
  query: string;
  setQuery: (value: string) => void;
  domainFilter: string;
  setDomainFilter: (value: string) => void;
  codeFilter: string;
  setCodeFilter: (value: string) => void;
  levelFilter: string;
  setLevelFilter: (value: string) => void;
  pageSize: number;
  setPageSize: (value: number) => void;
  page: number;
  setPage: (value: number) => void;
  filtered: PipelineDetailItem[];
  pageItems: PipelineDetailItem[];
  totalPages: number;
  totalCount: number;
  domainOptions: string[];
  codeOptions: string[];
  levelOptions: string[];
  showComparisonColumns: boolean;
};

function changeSearchText(change: CatalogDiffChange): string {
  return [change.severity, change.domain, change.code, change.recordId, change.message]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function changeHasComparison(change: CatalogDiffChange): boolean {
  const details = change.details ?? {};
  if (details.before !== undefined || details.after !== undefined) {
    return true;
  }
  return (
    change.code === "section_mapping_changed" ||
    change.code === "locale_gap" ||
    /(?: changed | mapping ).+ -> .+$/i.test(change.message)
  );
}

export function usePipelineTableStateForDiffChanges(
  changes: CatalogDiffChange[],
  defaultPageSize = 50,
): PipelineTableState {
  const [query, setQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [codeFilter, setCodeFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);

  const domainOptions = useMemo(
    () =>
      [...new Set(changes.map((change) => change.domain).filter(Boolean) as string[])].sort(
        (a, b) => a.localeCompare(b),
      ),
    [changes],
  );
  const codeOptions = useMemo(
    () =>
      [...new Set(changes.map((change) => change.code).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b),
      ),
    [changes],
  );
  const levelOptions = useMemo(
    () =>
      [...new Set(changes.map((change) => change.severity).filter(Boolean) as string[])].sort(
        (a, b) => a.localeCompare(b),
      ),
    [changes],
  );

  const filteredChanges = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return changes.filter((change) => {
      if (domainFilter && change.domain !== domainFilter) {
        return false;
      }
      if (codeFilter && change.code !== codeFilter) {
        return false;
      }
      if (levelFilter && change.severity !== levelFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return changeSearchText(change).includes(normalizedQuery);
    });
  }, [changes, query, domainFilter, codeFilter, levelFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredChanges.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [query, domainFilter, codeFilter, levelFilter, pageSize, changes.length]);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const pageChanges = useMemo(
    () => filteredChanges.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredChanges, safePage, pageSize],
  );

  const pageItems = useMemo(() => diffDetailItems(pageChanges), [pageChanges]);

  const showComparisonColumns = useMemo(() => {
    const sample = filteredChanges.slice(0, 200);
    return sample.some(changeHasComparison);
  }, [filteredChanges]);

  return {
    query,
    setQuery,
    domainFilter,
    setDomainFilter,
    codeFilter,
    setCodeFilter,
    levelFilter,
    setLevelFilter,
    pageSize,
    setPageSize,
    page: safePage,
    setPage,
    filtered: pageItems,
    pageItems,
    totalPages,
    totalCount: filteredChanges.length,
    domainOptions,
    codeOptions,
    levelOptions,
    showComparisonColumns,
  };
}

function itemSearchText(item: PipelineDetailItem): string {
  return [
    item.level,
    item.domain,
    item.code,
    item.recordId,
    item.message,
    item.detail,
    item.before,
    item.after,
    item.url,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function usePipelineTableState(
  items: PipelineDetailItem[],
  defaultPageSize = 50,
): PipelineTableState {
  const [query, setQuery] = useState("");
  const [domainFilter, setDomainFilter] = useState("");
  const [codeFilter, setCodeFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const [page, setPage] = useState(1);

  const domainOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.domain).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b),
      ),
    [items],
  );
  const codeOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.code).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b),
      ),
    [items],
  );
  const levelOptions = useMemo(
    () =>
      [...new Set(items.map((item) => item.level).filter(Boolean) as string[])].sort((a, b) =>
        a.localeCompare(b),
      ),
    [items],
  );

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return items.filter((item) => {
      if (domainFilter && item.domain !== domainFilter) {
        return false;
      }
      if (codeFilter && item.code !== codeFilter) {
        return false;
      }
      if (levelFilter && item.level !== levelFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return itemSearchText(item).includes(normalizedQuery);
    });
  }, [items, query, domainFilter, codeFilter, levelFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [query, domainFilter, codeFilter, levelFilter, pageSize, items.length]);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const pageItems = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize],
  );

  const showComparisonColumns = useMemo(
    () => items.some((item) => Boolean(item.before?.trim() || item.after?.trim())),
    [items],
  );

  return {
    query,
    setQuery,
    domainFilter,
    setDomainFilter,
    codeFilter,
    setCodeFilter,
    levelFilter,
    setLevelFilter,
    pageSize,
    setPageSize,
    page: safePage,
    setPage,
    filtered,
    pageItems,
    totalPages,
    totalCount: filtered.length,
    domainOptions,
    codeOptions,
    levelOptions,
    showComparisonColumns,
  };
}
