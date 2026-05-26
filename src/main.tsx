import React from "react";
import ReactDOM from "react-dom/client";
import { I18nextProvider } from "react-i18next";
import App from "./App";
import "./styles.css";
import { loadSettings } from "./api/tauri";
import { initOverlayI18n } from "./i18n/overlay";
import { resolveUiLocale } from "./i18n";

async function bootstrap() {
  let language = "zh-TW" as ReturnType<typeof resolveUiLocale>;
  try {
    const settings = await loadSettings();
    // Locale is unified: same value drives both catalog data and UI chrome.
    language = resolveUiLocale(settings.locale ?? settings.language);
  } catch {
    // fall back to default; still mount the UI so the user can fix settings.
  }
  const i18n = await initOverlayI18n(language);
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
