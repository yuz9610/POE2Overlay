import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { saveBdManagerSettings } from "../src/api/tauri";
import { setI18nLanguage, UI_LOCALES, resolveUiLocale } from "../src/i18n";
import type { UiLocaleId } from "../src/types";
import BuildDetailView from "./BuildDetailView";
import BuildDraftDetailView from "./BuildDraftDetailView";
import BuildListView from "./BuildListView";
import {
  useBuildList,
  type BuildListSelection,
} from "./useBuildList";
import { appLog } from "../src/shared/appLog";

type ManagerView = "list" | "detail";

export default function App() {
  const { t, i18n } = useTranslation();

  useEffect(() => {
    appLog.info("bd-ui-app", "mount");
  }, []);

  const { items, listError, loading, reload } = useBuildList();
  const [view, setView] = useState<ManagerView>("list");
  const [selection, setSelection] = useState<BuildListSelection | null>(null);
  const [language, setLanguage] = useState<UiLocaleId>(() =>
    resolveUiLocale(i18n.language),
  );

  const openDetail = (next: BuildListSelection) => {
    appLog.info("bd-ui-app", "view.detail", {
      file: next.fileName,
      kind: next.kind,
    });
    setSelection(next);
    setView("detail");
  };

  const backToList = () => {
    appLog.info("bd-ui-app", "view.list");
    setView("list");
    setSelection(null);
  };

  const handleLanguageChange = useCallback(
    async (next: UiLocaleId) => {
      if (next === language) {
        return;
      }
      setLanguage(next);
      try {
        await setI18nLanguage(i18n, "bd-manager", next);
        await saveBdManagerSettings({ language: next });
      } catch (error) {
        appLog.warn("bd-manager-ui-i18n", "save.failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    },
    [i18n, language],
  );

  return (
    <div className="bd-manager-app">
      <header className="bd-manager-header">
        <div className="bd-manager-header-titles">
          <h1>{t("app.title")}</h1>
          <p
            className="bd-manager-subtitle"
            dangerouslySetInnerHTML={{ __html: renderSubtitle(t("app.subtitle")) }}
          />
        </div>
        <label className="bd-manager-locale-picker">
          <span>{t("language.label", { ns: "shared" })}</span>
          <select
            value={language}
            onChange={(event) =>
              void handleLanguageChange(event.target.value as UiLocaleId)
            }
          >
            {UI_LOCALES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.nativeLabel}
              </option>
            ))}
          </select>
        </label>
      </header>
      <main className="bd-manager-main">
        {view === "list" ? (
          <BuildListView
            items={items}
            listError={listError}
            loading={loading}
            onReload={reload}
            onSelect={openDetail}
            onImported={openDetail}
          />
        ) : selection?.kind === "draft" ? (
          <BuildDraftDetailView
            fileName={selection.fileName}
            onBack={backToList}
            onSaved={reload}
          />
        ) : selection ? (
          <BuildDetailView
            fileName={selection.fileName}
            onBack={backToList}
            onSaved={reload}
          />
        ) : null}
      </main>
    </div>
  );
}

function renderSubtitle(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}
