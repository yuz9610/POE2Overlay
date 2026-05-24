import type { AreaEvent, AreaReward } from "../types";

export const AREA_CATALOG_EDIT_SESSION_KEY = "poe2-overlay-area-catalog-edit";

export type AreaCatalogDevEditMode = "map" | "town";

export interface AreaCatalogDevEditDraft {
  hint: string;
  rewards: AreaReward[];
}

export function isAreaCatalogEditEnabled(area: AreaEvent): boolean {
  return Boolean(area.catalogEditMapName);
}

export function areaCatalogEditMode(area: AreaEvent): AreaCatalogDevEditMode {
  return area.isTown ? "town" : "map";
}

export function displayTownRewardLabel(townName: string, label: string): string {
  const trimmed = label.trim();
  const prefix = `${townName.trim()}-`;
  if (trimmed.startsWith(prefix)) {
    return trimmed.slice(prefix.length);
  }
  return trimmed;
}

export function buildAreaCatalogEditDraft(area: AreaEvent): AreaCatalogDevEditDraft {
  const rewards = area.isTown
    ? area.rewards.map((reward) => ({
        ...reward,
        label: displayTownRewardLabel(area.area, reward.label),
        completed: false,
      }))
    : area.rewards.map((reward) => ({ ...reward, completed: false }));

  return {
    hint: area.hasCustomHint ? area.hint.trim() : "",
    rewards,
  };
}

export function readAreaCatalogEditSessionEnabled(): boolean {
  try {
    return sessionStorage.getItem(AREA_CATALOG_EDIT_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeAreaCatalogEditSessionEnabled(enabled: boolean) {
  try {
    if (enabled) {
      sessionStorage.setItem(AREA_CATALOG_EDIT_SESSION_KEY, "1");
    } else {
      sessionStorage.removeItem(AREA_CATALOG_EDIT_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

export function emptyEditableReward(): AreaReward {
  return { label: "", text: "", priority: "", completed: false };
}
