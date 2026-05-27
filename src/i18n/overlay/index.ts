import { createI18nInstance, type InitI18nOptions } from "..";
import buildDisplayEn from "../buildDisplay/en";
import buildDisplayZhCN from "../buildDisplay/zh-CN";
import buildDisplayZhTW from "../buildDisplay/zh-TW";
import sharedEn from "../shared/en";
import sharedZhCN from "../shared/zh-CN";
import sharedZhTW from "../shared/zh-TW";
import overlayEn from "./en";
import overlayZhCN from "./zh-CN";
import overlayZhTW from "./zh-TW";
import type { UiLocaleId } from "../../types";

const RESOURCES: InitI18nOptions["resources"] = {
  "zh-TW": {
    overlay: overlayZhTW,
    shared: sharedZhTW,
    buildDisplay: buildDisplayZhTW,
  },
  "zh-CN": {
    overlay: overlayZhCN,
    shared: sharedZhCN,
    buildDisplay: buildDisplayZhCN,
  },
  en: {
    overlay: overlayEn,
    shared: sharedEn,
    buildDisplay: buildDisplayEn,
  },
};

export function initOverlayI18n(language: UiLocaleId) {
  return createI18nInstance({
    binary: "overlay",
    defaultNs: "overlay",
    resources: RESOURCES,
    language,
  });
}
