import React from "react";
import ReactDOM from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import App from "./App";
import { loadBdManagerSettings } from "../src/api/tauri";
import { resolveUiLocale } from "../src/i18n";
import { initBdManagerI18n } from "../src/i18n/bd-manager";
import { appLog } from "../src/shared/appLog";
import "./styles.css";

async function bootstrap() {
  let language = resolveUiLocale(undefined);
  try {
    const settings = await loadBdManagerSettings();
    language = resolveUiLocale(settings.language);
  } catch (error) {
    appLog.warn("bd-manager-ui-i18n", "settings.load.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const i18n = await initBdManagerI18n(language);

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
