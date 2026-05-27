import { ALL_CARD_PANEL_KEYS, type CardPanelKey } from "./types";

export const CARD_PANEL_EXPAND_TOGGLES_KEY = "poe2-overlay-panel-expand-toggles";
export const COLLAPSED_PANELS_KEY = "poe2-overlay-collapsed-panels";
export const SMART_RESIZE_ENABLED_KEY = "poe2-overlay-smart-resize-enabled";

const DEFAULT_COLLAPSED_PANELS: CardPanelKey[] = [
  "passives",
  "transition",
  "collection",
];
export const GEAR_VISIBILITY_KEY_PREFIX = "poe2-overlay-gear-visibility";

function gearVisibilityStorageKey(profileName: string): string {
  return `${GEAR_VISIBILITY_KEY_PREFIX}:${profileName}`;
}

export function resolveGearVisibility(
  profileName: string,
  gearIds: readonly string[],
): ReadonlySet<string> {
  const stored = loadGearVisibility(profileName);
  if (stored.size > 0) {
    return stored;
  }
  return new Set(gearIds);
}

export function loadGearVisibility(profileName: string): ReadonlySet<string> {
  if (!profileName) {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(gearVisibilityStorageKey(profileName));
    if (!raw) {
      return new Set();
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return new Set();
    }
    return new Set(parsed.filter((id): id is string => typeof id === "string"));
  } catch {
    return new Set();
  }
}

export function saveGearVisibility(
  profileName: string,
  visibleIds: ReadonlySet<string>,
): void {
  if (!profileName) {
    return;
  }
  try {
    window.localStorage.setItem(
      gearVisibilityStorageKey(profileName),
      JSON.stringify([...visibleIds]),
    );
  } catch {
    // ignore quota / private mode errors
  }
}

export function defaultCardPanelExpandToggles(): Record<CardPanelKey, boolean> {
  return {
    area: false,
    equipment: false,
    transition: false,
    skills: false,
    passives: false,
    collection: false,
    dev: false,
  };
}

export function expandedCardPanelExpandToggles(): Record<CardPanelKey, boolean> {
  return ALL_CARD_PANEL_KEYS.reduce<Record<CardPanelKey, boolean>>(
    (next, panel) => {
      next[panel] = true;
      return next;
    },
    { ...defaultCardPanelExpandToggles() },
  );
}

export function loadCardPanelExpandToggles(): Record<CardPanelKey, boolean> {
  const defaults = defaultCardPanelExpandToggles();
  try {
    const raw = window.localStorage.getItem(CARD_PANEL_EXPAND_TOGGLES_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<Record<CardPanelKey, boolean>>;
    return ALL_CARD_PANEL_KEYS.reduce<Record<CardPanelKey, boolean>>((next, panel) => {
      next[panel] = Boolean(parsed[panel]);
      return next;
    }, { ...defaults });
  } catch {
    return defaults;
  }
}

export function saveCardPanelExpandToggles(toggles: Record<CardPanelKey, boolean>) {
  window.localStorage.setItem(
    CARD_PANEL_EXPAND_TOGGLES_KEY,
    JSON.stringify(toggles),
  );
}

export function loadCollapsedPanels(): CardPanelKey[] {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_PANELS_KEY);
    if (!raw) {
      return [...DEFAULT_COLLAPSED_PANELS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_COLLAPSED_PANELS];
    }
    return parsed.filter((panel): panel is CardPanelKey =>
      ALL_CARD_PANEL_KEYS.includes(panel as CardPanelKey),
    );
  } catch {
    return [...DEFAULT_COLLAPSED_PANELS];
  }
}

export function saveCollapsedPanels(panels: readonly CardPanelKey[]) {
  window.localStorage.setItem(COLLAPSED_PANELS_KEY, JSON.stringify([...panels]));
}

export function loadSmartResizeEnabled(): boolean {
  try {
    return window.localStorage.getItem(SMART_RESIZE_ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSmartResizeEnabled(enabled: boolean) {
  window.localStorage.setItem(SMART_RESIZE_ENABLED_KEY, String(enabled));
}
