import { createI18nInstance, type InitI18nOptions } from "..";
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
  },
  "zh-CN": {
    overlay: overlayZhCN,
    shared: sharedZhCN,
  },
  en: {
    overlay: overlayEn,
    shared: sharedEn,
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
