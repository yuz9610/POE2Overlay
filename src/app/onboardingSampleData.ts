import {
  deriveClientTxtHealth,
  type ClientTxtHealthViewModel,
  type WatcherStatusViewModel,
} from "./watcherStatusView";
import type {
  AreaEvent,
  BuildInfo,
  CharacterInfo,
  ProfilesState,
} from "../types";

export const ONBOARDING_SAMPLE_BUILD_FILE = "onboarding-sample.json";

/** 引導裝備卡預設展開的詞條（對應 onboarding-sample.json gear id）。 */
export const ONBOARDING_SAMPLE_EXPAND_GEAR_ID = "demo-bow";

export const ONBOARDING_SAMPLE_PROFILE_NAME = "Sample Ranger";

export const ONBOARDING_SAMPLE_CHARACTER: CharacterInfo = {
  name: ONBOARDING_SAMPLE_PROFILE_NAME,
  className: "遊俠",
  level: 16,
  timestamp: "onboarding-sample",
};

export const ONBOARDING_SAMPLE_COMPACT_TOAST = {
  key: "onboarding-compact-toast",
  area: "皆伐",
  isTown: false,
  areaLevel: 4,
  hint: "先找營地拿寶石",
  extraHint: "（示範）浮球換區時會短暫顯示區域與 BD 提示",
};

export const ONBOARDING_SAMPLE_AREA: AreaEvent = {
  area: "皆伐",
  areaLevel: 4,
  section: "ACT1",
  hint: "先找營地拿寶石",
  extraHint: "",
  rewards: [
    {
      label: "神秘營地",
      text: "技能寶石 (lv1)",
      priority: "H",
      completed: false,
    },
    {
      label: "腐敗獸群",
      text: "10冰抗",
      priority: "M",
      completed: false,
    },
  ],
  hasCustomHint: true,
  timestamp: "onboarding-sample",
  isTown: false,
  previousMap: null,
  catalogEditMapName: "皆伐",
};

export function buildOnboardingSampleProfilesState(
  buildFile: string,
): ProfilesState {
  return {
    activeProfileName: ONBOARDING_SAMPLE_PROFILE_NAME,
    activeBuildFile: buildFile,
    profiles: [
      {
        name: ONBOARDING_SAMPLE_PROFILE_NAME,
        className: ONBOARDING_SAMPLE_CHARACTER.className,
        level: ONBOARDING_SAMPLE_CHARACTER.level,
        lastSeen: ONBOARDING_SAMPLE_CHARACTER.timestamp,
        buildFile,
        active: true,
      },
    ],
  };
}

export const ONBOARDING_SAMPLE_BUILD_WARNING =
  "（示範）找不到 BD 檔案時會出現此類提示，可從設定重新指定。";

/** 示範用路徑（檔案不存在），與 watcher 實際錯誤文案一致。 */
export const ONBOARDING_SAMPLE_CLIENT_TXT_PATH =
  "C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt";

export const ONBOARDING_SAMPLE_CLIENT_TXT_ERROR = `找不到 Client.txt：${ONBOARDING_SAMPLE_CLIENT_TXT_PATH}`;

export const ONBOARDING_SAMPLE_CLIENT_TXT_WARNING = `（示範）${ONBOARDING_SAMPLE_CLIENT_TXT_ERROR}`;

export const ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW: WatcherStatusViewModel = {
  state: "pathInvalid",
  label: "Client.txt 路徑無效",
  severity: "error",
  suggestedAction:
    "確認路徑指向實際的 Client.txt，並確認檔案可讀。",
  detailMessage: ONBOARDING_SAMPLE_CLIENT_TXT_ERROR,
  lastSessionEvent: null,
  clientLogFreshness: "none",
};

export const ONBOARDING_SAMPLE_CLIENT_TXT_HEALTH: ClientTxtHealthViewModel =
  deriveClientTxtHealth(ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW);

export function withOnboardingExtraHint(
  buildInfo: BuildInfo | null,
  area: AreaEvent,
): AreaEvent {
  if (!buildInfo) {
    return area;
  }
  const extra =
    buildInfo.extraHints
      ?.find((entry) => entry.name === area.area)
      ?.hint?.trim() ?? "（示範）BD 可為特定區域提供額外提示。";
  return {
    ...area,
    extraHint: extra || area.extraHint,
  };
}
