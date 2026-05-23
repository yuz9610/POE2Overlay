import { useEffect, useState } from "react";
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
import { loadGemIndex, type GemIndex } from "../src/utils/gemIndex";
import { appLog } from "../src/shared/appLog";

export type CatalogLoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

export function useAreasCatalog() {
  const [state, setState] = useState<
    CatalogLoadState<Map<string, AreaCatalogEntrySummary>>
  >({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    void loadAreasCatalogSummary()
      .then((summary) => {
        if (cancelled) {
          return;
        }
        const byName = new Map(
          summary.areas.map((entry) => [entry.name, entry]),
        );
        setState({ status: "ready", data: byName });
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
  }, []);

  return state;
}

export function useModifierFamilies() {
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
  }, []);

  return state;
}

export function useGemCatalog() {
  const [state, setState] = useState<CatalogLoadState<GemIndex>>({
    status: "loading",
  });

  useEffect(() => {
    let cancelled = false;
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
  }, []);

  return state;
}

export function useGearCatalog() {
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
  }, []);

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
