import { createI18nInstance, type InitI18nOptions } from "..";
import sharedEn from "../shared/en";
import sharedZhCN from "../shared/zh-CN";
import sharedZhTW from "../shared/zh-TW";
import catalogEn from "./en";
import catalogZhCN from "./zh-CN";
import catalogZhTW from "./zh-TW";
import type { UiLocaleId } from "../../types";

const RESOURCES: InitI18nOptions["resources"] = {
  "zh-TW": {
    catalog: catalogZhTW,
    shared: sharedZhTW,
  },
  "zh-CN": {
    catalog: catalogZhCN,
    shared: sharedZhCN,
  },
  en: {
    catalog: catalogEn,
    shared: sharedEn,
  },
};

export function initCatalogDevI18n(language: UiLocaleId) {
  return createI18nInstance({
    binary: "catalog-dev",
    defaultNs: "catalog",
    resources: RESOURCES,
    language,
  });
}
