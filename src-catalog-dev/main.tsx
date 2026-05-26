import React from "react";
import ReactDOM from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import App from "./App";
import { loadCatalogDevSettings } from "../src/api/tauri";
import { resolveUiLocale } from "../src/i18n";
import { initCatalogDevI18n } from "../src/i18n/catalog-dev";
import { appLog } from "../src/shared/appLog";
import "./styles.css";

async function bootstrap() {
  let language = resolveUiLocale(undefined);
  try {
    const settings = await loadCatalogDevSettings();
    language = resolveUiLocale(settings.language);
  } catch (error) {
    appLog.warn("catalog-dev-ui-i18n", "settings.load.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const i18n = await initCatalogDevI18n(language);

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
