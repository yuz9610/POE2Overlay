import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { clampCompactAreaHintDurationMs } from "../app/overlayState";
import { detectClientTxt, pickClientTxtPath } from "../api/tauri";
import type {
  ClientTxtHealthViewModel,
  WatcherStatusViewModel,
} from "../app/watcherStatusView";
import type {
  AppSettings,
  CatalogLocaleId,
  OverlayHotkeyStatus,
  ProfilesState,
  UiLocaleId,
} from "../types";
import { setI18nLanguage, UI_LOCALES } from "../i18n";
import { OverlayHotkeySection } from "./OverlayHotkeySection";
import { WatcherStatusSection } from "./WatcherStatusSection";

interface Props {
  settings: AppSettings;
  buildFiles: string[];
  buildFileWarning: string | null;
  clientTxtHealth: ClientTxtHealthViewModel;
  watcherStatusView: WatcherStatusViewModel;
  profilesState: ProfilesState | null;
  error: string | null;
  hotkeyStatus: OverlayHotkeyStatus | null;
  onSaveHotkey: (
    patch: Partial<Pick<AppSettings, "overlayHotkeyEnabled" | "overlayHotkey">>,
  ) => Promise<OverlayHotkeyStatus>;
  onSave: (settings: AppSettings) => void;
  onSaveLanguage: (language: UiLocaleId) => Promise<void> | void;
  onClose: () => void;
  onProfileChange: (name: string) => Promise<void>;
  onProfileBuildChange: (buildFile: string) => Promise<void>;
  onRestartWalkthrough?: () => void;
}

function effectiveCatalogLocale(value: AppSettings["locale"]): CatalogLocaleId {
  return value && value.length > 0 ? value : "zh-TW";
}

function isSettingsDirty(draft: AppSettings, saved: AppSettings) {
  return (
    draft.clientTxtPath !== saved.clientTxtPath ||
    draft.showWhenNoHint !== saved.showWhenNoHint ||
    draft.devMode !== saved.devMode ||
    Math.round(draft.opacity * 100) !== Math.round(saved.opacity * 100) ||
    draft.compactAreaHintEnabled !== saved.compactAreaHintEnabled ||
    clampCompactAreaHintDurationMs(draft.compactAreaHintDurationMs) !==
      clampCompactAreaHintDurationMs(saved.compactAreaHintDurationMs) ||
    effectiveCatalogLocale(draft.locale) !== effectiveCatalogLocale(saved.locale)
  );
}

export function SettingsPanel({
  settings,
  buildFiles,
  buildFileWarning,
  clientTxtHealth,
  watcherStatusView,
  profilesState,
  error,
  hotkeyStatus,
  onSaveHotkey,
  onSave,
  onSaveLanguage,
  onClose,
  onProfileChange,
  onProfileBuildChange,
  onRestartWalkthrough,
}: Props) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState(settings);
  const [detectMsg, setDetectMsg] = useState<string | null>(null);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [switchingProfile, setSwitchingProfile] = useState(false);
  const [savingBuildFile, setSavingBuildFile] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const dirty = isSettingsDirty(draft, settings);
  const activeBuildFile = profilesState?.activeBuildFile ?? "";
  const currentLocale = effectiveCatalogLocale(draft.locale);

  const requestClose = useCallback(() => {
    if (dirty) {
      setConfirmOpen(true);
      return;
    }
    onClose();
  }, [dirty, onClose]);

  const detectPath = async () => {
    setDetectMsg(null);
    try {
      const path = await detectClientTxt();
      if (path) {
        setDraft((d) => ({ ...d, clientTxtPath: path }));
        setDetectMsg(t("settings.detected", { path }));
      } else {
        setDetectMsg(t("settings.detectMiss"));
      }
    } catch (e) {
      setDetectMsg(String(e));
    }
  };

  const browsePath = async () => {
    setDetectMsg(null);
    try {
      const path = await pickClientTxtPath();
      if (path) {
        setDraft((d) => ({ ...d, clientTxtPath: path }));
        setDetectMsg(t("settings.selected", { path }));
      }
    } catch (e) {
      setDetectMsg(String(e));
    }
  };

  const handleProfileChange = async (name: string) => {
    if (!name || name === profilesState?.activeProfileName) {
      return;
    }
    setProfileMsg(null);
    setSwitchingProfile(true);
    try {
      await onProfileChange(name);
    } catch (e) {
      setProfileMsg(String(e));
    } finally {
      setSwitchingProfile(false);
    }
  };

  const handleBuildChange = async (buildFile: string) => {
    if (buildFile === activeBuildFile || savingBuildFile) {
      return;
    }
    setProfileMsg(null);
    setSavingBuildFile(true);
    try {
      await onProfileBuildChange(buildFile);
    } catch (e) {
      setProfileMsg(String(e));
    } finally {
      setSavingBuildFile(false);
    }
  };

  const handleLanguageChange = async (next: UiLocaleId) => {
    if (next === currentLocale) {
      return;
    }
    setDraft((d) => ({ ...d, locale: next as CatalogLocaleId }));
    await setI18nLanguage(i18n, "overlay", next);
    try {
      await onSaveLanguage(next);
    } catch (e) {
      // Logged at the persistence boundary; surface lightly here for the user.
      setProfileMsg(String(e));
    }
  };

  return (
    <div className="settings-panel">
      <div className="settings-panel__toolbar">
        <h2>{t("settings.title")}</h2>
        <button
          type="button"
          className="chrome-btn chrome-btn--close"
          onClick={requestClose}
          title={t("settings.closeTooltip")}
          aria-label={t("settings.closeTooltip")}
        >
          ×
        </button>
      </div>
      <div className="settings-panel__body">
        <label className="field">
          <span>{t("language.label", { ns: "shared" })}</span>
          <select
            value={currentLocale}
            onChange={(event) =>
              void handleLanguageChange(event.target.value as UiLocaleId)
            }
          >
            {UI_LOCALES.map((locale) => (
              <option key={locale.id} value={locale.id}>
                {locale.nativeLabel}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t("settings.profileLabel")}</span>
          <select
            value={profilesState?.activeProfileName ?? ""}
            disabled={switchingProfile || !profilesState?.profiles.length}
            onChange={(e) => void handleProfileChange(e.target.value)}
          >
            {!profilesState?.profiles.length ? (
              <option value="">{t("settings.profileEmpty")}</option>
            ) : (
              profilesState.profiles.map((profile) => (
                <option key={profile.name} value={profile.name}>
                  {profile.name}
                  {profile.className
                    ? t("settings.profileLevelSuffix", {
                        className: profile.className,
                        level: profile.level,
                      })
                    : ""}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>{t("settings.buildLabel")}</span>
          <select
            value={activeBuildFile}
            disabled={
              savingBuildFile ||
              switchingProfile ||
              !profilesState?.activeProfileName
            }
            onChange={(e) => void handleBuildChange(e.target.value)}
          >
            <option value="">{t("settings.buildNone")}</option>
            {activeBuildFile && !buildFiles.includes(activeBuildFile) ? (
              <option value={activeBuildFile}>
                {activeBuildFile}
                {t("settings.buildMissingSuffix")}
              </option>
            ) : null}
            {buildFiles.map((file) => (
              <option key={file} value={file}>
                {file}
              </option>
            ))}
          </select>
        </label>
        {buildFileWarning && <p className="error">{buildFileWarning}</p>}
        {profileMsg && <p className="error">{profileMsg}</p>}
        <p className="hint">{t("settings.profileHint")}</p>

        <label className="field">
          <span>{t("settings.clientTxtLabel")}</span>
          <input
            type="text"
            value={draft.clientTxtPath}
            onChange={(e) =>
              setDraft((d) => ({ ...d, clientTxtPath: e.target.value }))
            }
            placeholder={t("settings.clientTxtPlaceholder")}
          />
        </label>
        <div className="row">
          <button type="button" onClick={() => void browsePath()}>
            {t("action.browse", { ns: "shared" })}
          </button>
          <button type="button" onClick={() => void detectPath()}>
            {t("action.detect", { ns: "shared" })}
          </button>
        </div>
        {detectMsg && <p className="msg">{detectMsg}</p>}
        <WatcherStatusSection
          health={clientTxtHealth}
          viewModel={watcherStatusView}
          savedClientTxtPath={settings.clientTxtPath}
          draftClientTxtPath={draft.clientTxtPath}
        />

        <label className="check">
          <input
            type="checkbox"
            checked={draft.showWhenNoHint}
            onChange={(e) =>
              setDraft((d) => ({ ...d, showWhenNoHint: e.target.checked }))
            }
          />
          {t("settings.showWhenNoHint")}
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.devMode}
            onChange={(e) =>
              setDraft((d) => ({ ...d, devMode: e.target.checked }))
            }
          />
          {t("settings.devMode")}
        </label>
        <label className="field">
          <span>
            {t("settings.opacityLabel", {
              percent: Math.round(draft.opacity * 100),
            })}
          </span>
          <input
            type="range"
            min="20"
            max="100"
            step="5"
            value={Math.round(draft.opacity * 100)}
            onChange={(e) =>
              setDraft((d) => ({ ...d, opacity: Number(e.target.value) / 100 }))
            }
          />
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={draft.compactAreaHintEnabled}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                compactAreaHintEnabled: e.target.checked,
              }))
            }
          />
          {t("settings.compactHintEnabled")}
        </label>
        <label className="field">
          <span>
            {t("settings.compactHintDuration", {
              seconds: (
                clampCompactAreaHintDurationMs(draft.compactAreaHintDurationMs) /
                1000
              )
                .toFixed(1)
                .replace(/\.0$/, ""),
            })}
          </span>
          <input
            type="range"
            min="1500"
            max="10000"
            step="500"
            disabled={!draft.compactAreaHintEnabled}
            value={clampCompactAreaHintDurationMs(draft.compactAreaHintDurationMs)}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                compactAreaHintDurationMs: Number(e.target.value),
              }))
            }
          />
        </label>

        <OverlayHotkeySection
          settings={settings}
          hotkeyStatus={hotkeyStatus}
          onSaveHotkey={onSaveHotkey}
        />

        <p className="hint">{t("settings.bottomHintGame")}</p>
        <p className="hint">{t("settings.bottomHintInteract")}</p>
        {onRestartWalkthrough ? (
          <div className="row">
            <button type="button" className="ghost" onClick={onRestartWalkthrough}>
              {t("settings.restartWalkthrough")}
            </button>
          </div>
        ) : null}
        {error && <p className="error">{error}</p>}
      </div>

      {confirmOpen && (
        <div
          className="confirm-dialog__backdrop"
          onMouseDown={() => setConfirmOpen(false)}
        >
          <div
            className="confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-confirm-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="confirm-dialog__header">
              <h3 id="settings-confirm-title">
                {t("settings.confirmDirty.title")}
              </h3>
              <button
                type="button"
                className="chrome-btn chrome-btn--close"
                onClick={() => setConfirmOpen(false)}
                title={t("settings.confirmDirty.closeButton")}
                aria-label={t("settings.confirmDirty.closeButton")}
              >
                ×
              </button>
            </div>
            <p className="confirm-dialog__message">
              {t("settings.confirmDirty.message")}
            </p>
            <div className="confirm-dialog__actions">
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onSave(draft);
                }}
              >
                {t("settings.confirmDirty.saveAndClose")}
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setConfirmOpen(false);
                  onClose();
                }}
              >
                {t("settings.confirmDirty.discardAndClose")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
