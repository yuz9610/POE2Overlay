import { deriveClientTxtHealth } from "./watcherStatusView";
import type {
  ClientTxtHealthViewModel,
  WatcherStatusViewModel,
} from "./watcherStatusView";
import type {
  AreaEvent,
  BuildInfo,
  CharacterInfo,
  ProfilesState,
} from "../types";

/** Translator type compatible with `react-i18next`'s `t` (subset). */
type Translator = (key: string, options?: Record<string, unknown>) => string;

export const ONBOARDING_SAMPLE_BUILD_FILE = "onboarding-sample.json";

/** Onboarding equipment card opens this slot id by default. */
export const ONBOARDING_SAMPLE_EXPAND_GEAR_ID = "demo-bow";

export const ONBOARDING_SAMPLE_PROFILE_NAME = "Sample Ranger";

/** Demo Client.txt path string (file does not exist) — matches watcher copy. */
export const ONBOARDING_SAMPLE_CLIENT_TXT_PATH =
  "C:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2\\logs\\Client.txt";

/** Stable view model used by the demo (path-invalid). Shape only — labels are
 *  resolved via i18n at render time. */
export const ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW: WatcherStatusViewModel = {
  state: "pathInvalid",
  severity: "error",
  isStale: false,
  detailMessage: null,
  lastSessionEvent: null,
  clientLogFreshness: "none",
};

export const ONBOARDING_SAMPLE_CLIENT_TXT_HEALTH: ClientTxtHealthViewModel =
  deriveClientTxtHealth(ONBOARDING_SAMPLE_WATCHER_STATUS_VIEW);

export function buildOnboardingSampleProfilesState(
  buildFile: string,
  className: string,
  level: number,
): ProfilesState {
  return {
    activeProfileName: ONBOARDING_SAMPLE_PROFILE_NAME,
    activeBuildFile: buildFile,
    profiles: [
      {
        name: ONBOARDING_SAMPLE_PROFILE_NAME,
        className,
        level,
        lastSeen: "onboarding-sample",
        buildFile,
        active: true,
      },
    ],
  };
}

/** Localised sample character (class name uses the active UI locale). */
export function getOnboardingSampleCharacter(t: Translator): CharacterInfo {
  return {
    name: ONBOARDING_SAMPLE_PROFILE_NAME,
    className: t("onboarding.sampleClassName"),
    level: 16,
    timestamp: "onboarding-sample",
  };
}

export function getOnboardingSampleArea(t: Translator): AreaEvent {
  const areaName = t("onboarding.sampleAreaName");
  return {
    area: areaName,
    areaLevel: 4,
    section: "ACT1",
    hint: t("onboarding.sampleAreaHint"),
    extraHint: "",
    rewards: [
      {
        label: t("onboarding.sampleRewards.campLabel"),
        text: t("onboarding.sampleRewards.campText"),
        priority: "H",
        completed: false,
      },
      {
        label: t("onboarding.sampleRewards.mobLabel"),
        text: t("onboarding.sampleRewards.mobText"),
        priority: "M",
        completed: false,
      },
    ],
    hasCustomHint: true,
    timestamp: "onboarding-sample",
    isTown: false,
    previousMap: null,
    catalogEditMapName: areaName,
  };
}

export function getOnboardingSampleCompactToast(t: Translator) {
  return {
    key: "onboarding-compact-toast",
    area: t("onboarding.sampleAreaName"),
    isTown: false,
    areaLevel: 4,
    hint: t("onboarding.sampleAreaHint"),
    extraHint: t("onboarding.sampleCompactExtra"),
  };
}

export function getOnboardingSampleBuildWarning(t: Translator): string {
  return t("onboarding.sampleBuildWarning");
}

export function getOnboardingSampleClientTxtError(t: Translator): string {
  return t("onboarding.sampleClientTxtErrorPrefix", {
    path: ONBOARDING_SAMPLE_CLIENT_TXT_PATH,
  });
}

export function getOnboardingSampleClientTxtWarning(t: Translator): string {
  return t("onboarding.sampleClientTxtWarning", {
    path: ONBOARDING_SAMPLE_CLIENT_TXT_PATH,
  });
}

export function withOnboardingExtraHint(
  buildInfo: BuildInfo | null,
  area: AreaEvent,
  t: Translator,
): AreaEvent {
  if (!buildInfo) {
    return area;
  }
  // Onboarding fallback: try matching against the localized area name field
  // exposed by the demo build, or fall back to the canned hint copy. The
  // area lookup is best-effort because Build JSON 1.0 stores stable area
  // refs which the overlay resolves server-side before reaching here.
  const extra =
    buildInfo.extraHints?.find((entry) => entry.areaRef === area.area)?.hint?.trim() ??
    t("onboarding.sampleExtraHintFallback");
  return {
    ...area,
    extraHint: extra || area.extraHint,
  };
}
