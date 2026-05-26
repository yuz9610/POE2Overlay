import { useCallback, useEffect, useState } from "react";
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
} from "../types";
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
  onClose: () => void;
  onProfileChange: (name: string) => Promise<void>;
  onProfileBuildChange: (buildFile: string) => Promise<void>;
  onRestartWalkthrough?: () => void;
}

const LOCALE_OPTIONS: ReadonlyArray<{ value: CatalogLocaleId; label: string }> = [
  { value: "zh-TW", label: "繁體中文 (zh-TW)" },
  { value: "zh-CN", label: "简体中文 (zh-CN)" },
  { value: "en", label: "English (en)" },
];

function effectiveLocale(value: AppSettings["locale"]): CatalogLocaleId {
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
    effectiveLocale(draft.locale) !== effectiveLocale(saved.locale)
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
  onClose,
  onProfileChange,
  onProfileBuildChange,
  onRestartWalkthrough,
}: Props) {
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
        setDetectMsg(`已找到：${path}`);
      } else {
        setDetectMsg("未找到 Client.txt，請使用瀏覽或手動填寫路徑。");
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
        setDetectMsg(`已選擇：${path}`);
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

  return (
    <div className="settings-panel">
      <div className="settings-panel__toolbar">
        <h2>設定</h2>
        <button
          type="button"
          className="chrome-btn chrome-btn--close"
          onClick={requestClose}
          title="關閉設定"
          aria-label="關閉設定"
        >
          ×
        </button>
      </div>
      <div className="settings-panel__body">
        <label className="field">
          <span>角色 Profile</span>
          <select
            value={profilesState?.activeProfileName ?? ""}
            disabled={switchingProfile || !profilesState?.profiles.length}
            onChange={(e) => void handleProfileChange(e.target.value)}
          >
            {!profilesState?.profiles.length ? (
              <option value="">尚無 profile，進入遊戲後會自動建立</option>
            ) : (
              profilesState.profiles.map((profile) => (
                <option key={profile.name} value={profile.name}>
                  {profile.name}
                  {profile.className
                    ? `（${profile.className} Lv ${profile.level}）`
                    : ""}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="field">
          <span>Build 提示（此角色）</span>
          <select
            value={activeBuildFile}
            disabled={
              savingBuildFile ||
              switchingProfile ||
              !profilesState?.activeProfileName
            }
            onChange={(e) => void handleBuildChange(e.target.value)}
          >
            <option value="">不使用 BD</option>
            {activeBuildFile && !buildFiles.includes(activeBuildFile) ? (
              <option value={activeBuildFile}>{activeBuildFile}（檔案缺失）</option>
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
        <p className="hint">
          每個角色都有獨立的 BD 綁定與收集任務進度。Client.txt
          偵測到其他角色時會自動切換 profile 並載入該角色的 BD；也可在此手動切換。
        </p>

        <label className="field">
          <span>顯示語言（catalog data）</span>
          <select
            value={effectiveLocale(draft.locale)}
            onChange={(e) =>
              setDraft((d) => ({
                ...d,
                locale: e.target.value as CatalogLocaleId,
              }))
            }
          >
            {LOCALE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">
          切換後 catalog 顯示（區域 / 技能 / 底材 / 詞綴）會在儲存設定時重新載入；
          UI 介面文字仍維持原本語言（屬 I030-08）。
        </p>

        <label className="field">
          <span>Client.txt 路徑</span>
          <input
            type="text"
            value={draft.clientTxtPath}
            onChange={(e) =>
              setDraft((d) => ({ ...d, clientTxtPath: e.target.value }))
            }
            placeholder="C:\\...\\Path of Exile 2\\logs\\Client.txt"
          />
        </label>
        <div className="row">
          <button type="button" onClick={() => void browsePath()}>
            瀏覽…
          </button>
          <button type="button" onClick={() => void detectPath()}>
            自動偵測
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
          未配置提示時也顯示區域名
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.devMode}
            onChange={(e) =>
              setDraft((d) => ({ ...d, devMode: e.target.checked }))
            }
          />
          Dev 模式：顯示最新讀取到的 Client.txt 內容
        </label>
        <label className="field">
          <span>透明度：{Math.round(draft.opacity * 100)}%</span>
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
          浮球模式換區時顯示提示
        </label>
        <label className="field">
          <span>
            浮球提示時長：
            {(clampCompactAreaHintDurationMs(draft.compactAreaHintDurationMs) / 1000)
              .toFixed(1)
              .replace(/\.0$/, "")}
            秒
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

        <p className="hint">
          遊戲內需要開啟：設定 → 介面 → 寫入日誌文件。區域提示可編輯{" "}
          <code>data/catalog.db</code>；<code>rewards</code> 可使用{" "}
          <code>Q/M/H/O</code> priority（Quest 必做 / Must 全收集 / High / Optional），Must 會顯示在收集卡片。
        </p>
        <p className="hint">
          提示：按住 Alt 才能點擊 overlay；**Alt+Ctrl+拖曳** 可移動視窗（浮球模式相同）；按住 Alt 拖右下角手柄可調整大小；鬆開 Alt 後視窗會穿透。
        </p>
        {onRestartWalkthrough ? (
          <div className="row">
            <button type="button" className="ghost" onClick={onRestartWalkthrough}>
              重新查看功能引導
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
              <h3 id="settings-confirm-title">尚未儲存的變更</h3>
              <button
                type="button"
                className="chrome-btn chrome-btn--close"
                onClick={() => setConfirmOpen(false)}
                title="關閉"
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <p className="confirm-dialog__message">
              設定已修改，是否儲存後再離開？
            </p>
            <div className="confirm-dialog__actions">
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onSave(draft);
                }}
              >
                儲存
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setConfirmOpen(false);
                  onClose();
                }}
              >
                不儲存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
