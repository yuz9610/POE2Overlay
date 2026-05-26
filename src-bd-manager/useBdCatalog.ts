import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { logInvokeFailure } from "../src/api/invokeTimeout";
import {
  loadAreasCatalogSummary,
  loadGearCatalog,
  loadModifierFamilies,
} from "../src/api/tauri";
import type {
  AreaCatalogEntrySummary,
  GearCatalogSummary,
  ModifierFamilyEntry,
} from "../src/types";
import {
  clearGemIndexCache,
  loadGemIndex,
  type GemIndex,
} from "../src/utils/gemIndex";
import { appLog } from "../src/shared/appLog";

export type CatalogLoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

/**
 * Indexed view of the area catalog for BD Manager.
 *  - `byName` keyed by localized display name (legacy lookup path).
 *  - `bySlug` keyed by `stableId` (poe2db page slug; Build JSON 1.0 areaRef).
 *  - `summary` is the raw response so the UI can populate datalists.
 */
export interface AreasCatalogIndex {
  byName: Map<string, AreaCatalogEntrySummary>;
  bySlug: Map<string, AreaCatalogEntrySummary>;
  summary: AreaCatalogEntrySummary[];
}

export function useAreasCatalog() {
  const { i18n } = useTranslation();
  const [state, setState] = useState<CatalogLoadState<AreasCatalogIndex>>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;
    void loadAreasCatalogSummary()
      .then((summary) => {
        if (cancelled) {
          return;
        }
        const byName = new Map<string, AreaCatalogEntrySummary>();
        const bySlug = new Map<string, AreaCatalogEntrySummary>();
        for (const entry of summary.areas) {
          byName.set(entry.name, entry);
          if (entry.stableId) {
            bySlug.set(entry.stableId, entry);
          }
        }
        setState({
          status: "ready",
          data: { byName, bySlug, summary: summary.areas },
        });
        appLog.debug("bd-ui-catalog", "areas.ready", { count: byName.size });
      })
      .catch((error: unknown) => {
        logInvokeFailure("load_areas_catalog_summary", error);
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : String(error);
          appLog.warn("bd-ui-catalog", "areas.failed", { error: message });
          setState({ status: "error", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);

  return state;
}

export function useModifierFamilies() {
  const { i18n } = useTranslation();
  const [state, setState] = useState<
    CatalogLoadState<ModifierFamilyEntry[]>
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void loadModifierFamilies()
      .then((families) => {
        if (!cancelled) {
          setState({ status: "ready", data: families });
        }
      })
      .catch((error: unknown) => {
        logInvokeFailure("load_modifier_families", error);
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : String(error);
          setState({ status: "error", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);

  return state;
}

export function useGemCatalog() {
  const { i18n } = useTranslation();
  const [state, setState] = useState<CatalogLoadState<GemIndex>>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;
    clearGemIndexCache();
    void loadGemIndex()
      .then((index) => {
        if (!cancelled) {
          setState({ status: "ready", data: index });
          appLog.debug("bd-ui-catalog", "gems.ready", {
            count: index.allGems().length,
          });
        }
      })
      .catch((error: unknown) => {
        logInvokeFailure("load_gem_data", error);
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : String(error);
          appLog.warn("bd-ui-catalog", "gems.failed", { error: message });
          setState({ status: "error", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);

  return state;
}

export function useGearCatalog() {
  const { i18n } = useTranslation();
  const [state, setState] = useState<CatalogLoadState<GearCatalogSummary>>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;
    void loadGearCatalog()
      .then((catalog) => {
        if (!cancelled) {
          setState({ status: "ready", data: catalog });
          appLog.debug("bd-ui-catalog", "gear.ready", {
            slotOptions: catalog.slotOptions.length,
          });
        }
      })
      .catch((error: unknown) => {
        logInvokeFailure("load_gear_catalog", error);
        if (!cancelled) {
          const message =
            error instanceof Error ? error.message : String(error);
          appLog.warn("bd-ui-catalog", "gear.failed", { error: message });
          setState({ status: "error", message });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [i18n.language]);

  return state;
}

export function gemEnglishNames(index: GemIndex): string[] {
  const names = new Set<string>();
  for (const gem of index.allGems()) {
    if (!gem.slug) {
      continue;
    }
    names.add(gem.slug.replace(/_/g, " "));
  }
  return [...names].sort((left, right) => left.localeCompare(right));
}
