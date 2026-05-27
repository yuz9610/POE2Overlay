import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { loadGearCatalog, onLocaleChanged } from "../../api/tauri";
import { indexGearCatalog, type GearCatalogIndex } from "../../shared/buildDisplay";

export type GearCatalogIndexState =
  | { status: "loading" }
  | { status: "ready"; index: GearCatalogIndex }
  | { status: "error"; message: string };

export function useGearCatalogIndex(): GearCatalogIndexState {
  const { i18n } = useTranslation();
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<GearCatalogIndexState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void onLocaleChanged(() => {
      if (!cancelled) {
        setReloadToken((value) => value + 1);
      }
    }).then((dispose) => {
      if (cancelled) {
        void dispose();
      } else {
        unlisten = dispose;
      }
    });
    return () => {
      cancelled = true;
      void unlisten?.();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    void loadGearCatalog()
      .then((catalog) => {
        if (!cancelled) {
          setState({ status: "ready", index: indexGearCatalog(catalog) });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState({ status: "error", message: String(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadToken, i18n.language]);

  return state;
}
