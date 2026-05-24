import type { CatalogDiffChange, CatalogFetchDomainId, CatalogLocaleId } from "../../src/types";

export type PipelineDetailItem = {
  id: string;
  level?: string;
  domain?: string;
  code?: string;
  recordId?: string;
  message: string;
  detail?: string;
  before?: string;
  after?: string;
  url?: string;
  editable?: {
    domain: CatalogFetchDomainId;
    recordId: string;
    field: "displayName" | "modText";
    locale: CatalogLocaleId;
    tierRowKey?: string;
  };
};

export type PipelineDetailView = {
  title: string;
  items: PipelineDetailItem[];
  diffChanges?: CatalogDiffChange[];
  emptyMessage: string;
  hint?: string;
  allowLocaleEdit?: boolean;
};
