import { createI18nInstance, type InitI18nOptions } from "..";
import buildDisplayEn from "../buildDisplay/en";
import buildDisplayZhCN from "../buildDisplay/zh-CN";
import buildDisplayZhTW from "../buildDisplay/zh-TW";
import sharedEn from "../shared/en";
import sharedZhCN from "../shared/zh-CN";
import sharedZhTW from "../shared/zh-TW";
import bdEn from "./en";
import bdZhCN from "./zh-CN";
import bdZhTW from "./zh-TW";
import type { UiLocaleId } from "../../types";

const RESOURCES: InitI18nOptions["resources"] = {
  "zh-TW": {
    bd: bdZhTW,
    shared: sharedZhTW,
    buildDisplay: buildDisplayZhTW,
  },
  "zh-CN": {
    bd: bdZhCN,
    shared: sharedZhCN,
    buildDisplay: buildDisplayZhCN,
  },
  en: {
    bd: bdEn,
    shared: sharedEn,
    buildDisplay: buildDisplayEn,
  },
};

export function initBdManagerI18n(language: UiLocaleId) {
  return createI18nInstance({
    binary: "bd-manager",
    defaultNs: "bd",
    resources: RESOURCES,
    language,
  });
}
