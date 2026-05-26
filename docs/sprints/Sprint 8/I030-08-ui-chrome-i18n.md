# I030-08 UI chrome i18n

> **文檔目的**：本文件定義 Sprint 8 中 I030-08 的 task scope、驗收方式與文檔同步要求。為三 app 固定 UI 文案（chrome）建立 i18n framework 與 zh-TW / zh-CN / en 三語 baseline；每 binary 配獨立 UI locale 控制，與 I030-04 的 catalog locale 不共用。
> **不負責**：不承載 catalog / build domain data 的本地化（仍由 shared locale resolver 處理）；不重做 catalog area / gear / build 翻譯內容；不做 OS locale 自動偵測。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-08 UI chrome i18n（三 app 三 locale baseline，每 binary 獨立 UI locale） |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 8 |
| Status | Done |
| Dependencies | I030-01（locale context / resolver） |

## 需求

Overlay、BD Manager、Catalog Dev 的 UI chrome（按鈕、菜單、Settings label、提示訊息、空狀態文案等）目前多為硬寫繁體中文，無法切英文 / 簡中。本 task 引入前端 i18n framework，把 UI chrome strings 抽成 translation keys，並提供 zh-TW、zh-CN、en 三語 baseline；同時為每 binary 加上獨立的 UI locale 控制（與 I030-04 的 catalog data locale 分離）。

## Scope

- 選定前端 i18n framework（推薦 `react-i18next`；候選與否 Step 4 plan 階段定）；確認與 Vite 6 + React 19 整合無瑕疵。
- 建立 `src/i18n/` 結構：framework init、namespace 切分（建議按 app + shared）、resource 載入策略（bundle vs lazy）。
- 三 app 共用 chrome strings（如 cancel / save / loading / error）放 shared namespace；app-specific strings（Overlay 區域卡 header、BD Manager 編輯欄位、Catalog Dev section 標題等）放各 app 自己的 namespace。
- 抽 Overlay / BD Manager / Catalog Dev 所有 UI chrome 硬寫字串為 translation keys（不含 catalog data / build domain text）。
- 三語 baseline：zh-TW（既有文案）、zh-CN（簡轉繁或重新翻譯，task doc Step 4 定方針）、en。所有 keys 三語齊全；缺鍵時 fallback zh-TW → en。
- **每 binary 獨立 UI locale dropdown**：Overlay Settings、BD Manager Settings、Catalog Dev Settings 各自有 UI locale 設定鍵與 dropdown，互不共用，與 I030-04 catalog locale 也獨立。
- 切換 UI locale 即時生效，不必重啟。
- 更新 `docs/ARCHITECTURE.md`（i18n module 表）、`docs/USER_GUIDE.md`（UI locale 操作）、新增前端 i18n 開發指南於 `docs/ARCHITECTURE.md` 對應段落或新 doc（由 Step 4 決定）。

Non-goals：

- 不翻譯 catalog data（區域名、gear 名、modifier 等）— 屬 I030-02 / I030-04 / I011 範疇。
- 不翻譯 build domain text（build 內 stages / hints 等）— 屬 build 作者責任，未來再決定是否做 build-level 多語。
- 不做 OS locale 自動偵測（v1 維持手動選；未設定時 default zh-TW）。
- 不調整既有 i18n-relevant 邏輯之外的 UI 行為（純 string 抽離）。

## 驗證方式

- `npm.cmd run build`。
- `npm.cmd run check:encoding`。
- `npm.cmd run check:format`。
- `cargo clippy -- -D warnings`（若有 Rust 側 settings 欄位新增）。
- 手動：三 app 各自切 UI locale dropdown（zh-TW / zh-CN / en），所有 UI chrome 即時切換；catalog data locale 不受影響（驗證獨立性）。
- 手動：缺鍵情境 fallback zh-TW → en 顯示。
- 手動：app A 切英文後，app B 仍維持 zh-TW（驗證獨立性）。

## 成功標準

- 三 app 所有 UI chrome 字串可由 translation keys 切換語言。
- 三語 translation 檔案齊全（keys 覆蓋率 100%）。
- 每 binary 獨立 UI locale dropdown 可用且持久化。
- 切換 UI locale 不需重啟 app。
- UI locale 與 catalog locale 解耦，互不影響。
- 文檔同步完成（ARCHITECTURE.md + USER_GUIDE.md）。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（i18n module / SettingsPanel / 三 app 配置）。
- `docs/USER_GUIDE.md`（每 app UI locale 操作）。
- `docs/SPRINTS.md`（status 更新）。
- 若新增 i18n 開發指南 doc，更新 `docs/README.md § 目標信息架構`。

## Dependencies

- I030-01 locale context / resolver（Done Sprint 7）。
- 與 I030-04（catalog locale）刻意解耦：本 task 不修改 catalog locale 邏輯。

## 決策記錄（Step 4 階段 A confirmed 2026-05-25）

- **i18n framework**：`react-i18next` + `i18next`（業界標準、與 React 19 + Vite 6 相容；fallback / namespace / interpolation 內建）。不引入 backend plugin（離線 desktop 全 bundle in JS）。
- **Namespace 切分**：每 binary 一個專屬 namespace（`overlay` / `bd-manager` / `catalog-dev`）+ 共用 `shared`（cancel / save / loading / close / error 等通用詞）；defaultNS 為各 binary 自己的 namespace。
- **Resource 載入**：bundle in JS（每 binary 啟動時 import 對應的三語 resource 模組）。
- **Settings 儲存**：**每 binary 獨立 settings 檔案**，存放於 **`config/`** 目錄；`config/overlay-settings.json`（既有 `data/settings.json` 內容遷移過來）、`config/bd-manager-settings.json`、`config/catalog-dev-settings.json`。Rust 啟動時若偵測舊 `data/settings.json` 存在但 `config/overlay-settings.json` 不存在，自動 migrate。
- **UI locale 欄位**：每個 settings 檔案的欄位名直接命名為 `language`（snake_case `language`，不另用 `uiLocale`）；catalog data locale 維持 Overlay settings 的 `locale` 欄位（與 I030-04 解耦）。
- **fallback 鏈**：`<選擇語言> → zh-TW → en → key`；i18next `fallbackLng: ['zh-TW', 'en']`。
- **zh-CN / en baseline 來源**：自動翻譯（agent 直接產生），全 keys 三語齊全。zh-CN 採 zh-TW 轉簡 + 用語對照（設定→设置 / 儲存→保存 / 介面→界面 等）；en 採直接英譯，保留專有名詞（PoE 術語、檔名、域名 keep as-is）。
- **`characterOptions.ts` 中的 class / ascendancy 名詞**：歸 UI chrome（本 task 翻譯）。
- **scope 規模**：全 cover；`PipelinePanel.tsx` 約 222 條中文字串全部抽 keys。
- **批次策略**：一次做完（單一 task atomic scope；framework + 全 string extraction + 三 app dropdown）。
- **Dropdown label**：直接使用 `Language`（三 app header 一致）。
- **Step 5 acceptance follow-up（2026-05-25）**：將 Overlay 與 Catalog Dev 的 catalog data `locale` dropdown 與 UI Language dropdown 合併為**單一 dropdown**（共用 `settings.locale` 欄位）；label 改用 i18n key `language.label`，依語系顯示為「語言／语言／Language」。Overlay `AppSettings.language` 欄位移除（前端／Rust 結構皆刪除；舊 JSON 中遺留欄位由 serde 自動忽略）。BD Manager 無 catalog data locale 概念，dropdown 保留為單一 UI 控制，label 同樣使用 `language.label`。

## 成果（Step 4 階段 B 完成 2026-05-25）

### 主要產出

- **i18n framework 基礎建設**（`src/i18n/`）
  - `src/i18n/index.ts`：共用工廠 `createI18nInstance`（每 binary 獨立 i18next instance，避免跨 app 污染）、`setI18nLanguage`（即時切換 + appLog）、`resolveUiLocale`、`UI_LOCALES`、`UiLanguageId`。
  - `src/i18n/shared/{zh-TW,zh-CN,en}.ts`：共用 chrome（`action.*`、`state.*`、`common.*`、`language.*` dropdown 標籤）。
  - `src/i18n/{overlay,bd-manager,catalog-dev}/{zh-TW,zh-CN,en}.ts`：各 binary 專屬 namespace；繁中總計 ~36 KB、簡中 ~36 KB、英文 ~37 KB。
  - 各 binary `index.ts` 提供 `init<App>I18n(initialLocale)`（同步 import + `createI18nInstance`，啟動前可 `await`）。
  - fallback chain：`<選擇> → zh-TW → en → key`。
- **Settings 拆分 + 遷移到 `config/`**（Rust 側已具備，本 task 僅引用）
  - `src-tauri/src/paths.rs`：`config_dir()` 解析（exe-adjacent 優先 → cwd 候選 → 與 `data_dir()` 同層）；`init_config_dir()`（啟動時建立並從 `data/settings.json` 一次性 migrate 到 `config/overlay-settings.json`）；`overlay_settings_file()`、`bd_manager_settings_file()`、`catalog_dev_settings_file()`；保留 `legacy_settings_file()` 供遷移。
  - `src-tauri/src/settings.rs`：`AppSettings`（Overlay；統一 `locale` 欄位驅動 catalog data + UI；原 `language` 欄位 Step 5 合併後移除，serde 自動忽略舊 JSON 中遺留欄位）、`BdManagerSettings`、`CatalogDevSettings` 仍以 `language` 欄位作為統一 UI / browse locale；各自的 `load_*` / `save_*`；migrate 時若 `data/settings.json` 存在且 `config/overlay-settings.json` 不存在則自動轉換。
  - `src-tauri/src/lib.rs`：新增 IPC 命令 `load_bd_manager_settings`、`save_bd_manager_settings`、`load_catalog_dev_settings`、`save_catalog_dev_settings`；啟動時 `paths::init_config_dir()`；Overlay `save_settings` 內偵測 `locale_changed` 與 catalog data 重載解耦。
- **前端 IPC 與型別**
  - `src/api/tauri.ts`：新增 `loadBdManagerSettings`、`saveBdManagerSettings`、`loadCatalogDevSettings`、`saveCatalogDevSettings` wrapper。
  - `src/types.ts`：新增 `UiLocaleId`；`AppSettings.locale` 成為統一欄位（`language` 保留為 @deprecated，僅向後相容讀舊 settings 檔）；新增 `BdManagerSettings`、`CatalogDevSettings`，皆以 `language` 為統一欄位。
- **三 app entry 接入 i18n**
  - `src/main.tsx`、`src-bd-manager/main.tsx`、`src-catalog-dev/main.tsx`：載入對應 settings → `resolveUiLocale` → `await init<App>I18n(initialLocale)` → 用 `I18nextProvider` 包根節點。
- **UI chrome 全 cover（`t()` 化）**
  - **Overlay**（`src/`）：`SettingsPanel`、`WatcherStatusSection`、`OverlayHotkeySection`、`OverlayHotkeyConflictBanner`、`ClientTxtHealthIndicator`、`OnboardingWalkthrough{,CalloutBody}`、`OnboardingCompactPreview`、`DevPanel`、`WindowControls`、`AreaCatalogDevEditPanel`、`Build*Card`、`OverlayCard`、`PanelChromeActions`、`CollectionTaskPanel`、`FlaskReminderView`、`GemReminderView`、`utils/{areaDisplay,buildDisplay,rewardDisplay}.ts`、`app/{onboardingSampleData,onboardingWalkthroughSteps,watcherStatusView}.ts`。
  - **BD Manager**（`src-bd-manager/`）：`App`、`BuildListView`、`BuildDetailView`、`BuildDetailForms`、`BuildDraftDetailView`、`BuildDraftDetailForms`、`StageGearPanel`、`StagePassivesPanel`、`StageSkillsPanel`、`SkillLinkCard`、`SkillAttributeRequirements`、`GearPlanCard`、`GearPlanEditForm`、`components/{EditModal,EditableMultiSelectField,GemSearchPicker,MultiSelect,SelectionModal}`、`useBuildEditor`、`useBuildList`、`gemPickerOptions`、`gearCatalogUtils`、`skillLinkUtils`；`buildStateLabels.ts` 移除（合併至 `i18n/bd-manager/*.ts`）。
  - **Catalog Dev**（`src-catalog-dev/`）：`App`、`browse/CatalogBrowser`、`areas/AreaMapInspector`、`pipeline/PipelinePanel`（>2000 行；222 條中文字串全 `t()` 化，含 FETCH_DOMAIN_OPTIONS / LOCALE_OPTIONS / PHASE_LABELS / DOMAIN_ENTRY_POINTS 重構為 `t`-aware helper）、`pipeline/PipelineDetailTableView`、`pipeline/{fetchLocaleCoverage,pipelineIssueHelpers}`。
- **三 app 統一 dropdown**：Overlay `SettingsPanel`（頂端「語言／语言／Language」單一 dropdown，同時驅動 catalog data `locale` 與 UI i18n，刪除原獨立 catalog locale 區塊）；Catalog Dev `App` header（同樣合併單一 dropdown，刪除舊 `app.localeLabel` 第二個 select）；BD Manager `App` header（單一 UI dropdown，無 catalog data locale 概念）。皆透過 `setI18nLanguage` 即時切換 + `save_settings`／`save_catalog_dev_settings`／`save_bd_manager_settings` 寫回。dropdown label 改用 i18n key `language.label`，繁／簡／英顯示為「語言／语言／Language」。
- **Diagnostic logging**
  - 前端：`createI18nInstance` 內 `appLog.info("i18n.init.ready", …)`、`setI18nLanguage` 寫 `i18n.language.changed`、`missingKey` handler 寫 `appLog.warn("i18n.missingKey", …)`。
  - Rust：`save_settings` / `save_bd_manager_settings` / `save_catalog_dev_settings` 內 `log::info!`，標出 binary 與新 language。
- **保留為 schema/data 的中文字串**（非 UI chrome、確認不在本 task scope）
  - `src-bd-manager/characterOptions.ts`：class / ascendancy / gear-slot / weapon-set 名稱屬 build JSON schema 規範值（與 `Client.txt` 對齊），消費端用 `t(value)` 查 namespace 翻譯，原值即 i18n key。
  - `src-bd-manager/gemPickerOptions.ts`：未傳 `t` 時的繁中 fallback；`useBuildList.ts` 的繁中註解。

### 變更檔案統計

- 73 個檔案有改動（+2107 / −1244）；新增 `src/i18n/**` 目錄（4 個子資料夾、13 個檔案）與 `config/overlay-settings.json`（migrate 產物）。
- 新依賴：`i18next` + `react-i18next`（runtime）；`opencc-js`（devDep，後續 batch 翻譯腳本用，本次 zh-CN baseline 已手工撰寫）。

### 驗證結果

- `npm.cmd run check:encoding`：380 個檔案通過。
- `npm.cmd run check:format`：通過（自動 `cargo fmt` 一次補上 `paths.rs` 的格式）。
- `npm.cmd run build`：通過（`tsc --noEmit` 無誤；產出 `dist/index.html`、`dist/bd-manager.html`、`dist/catalog-dev.html`，各自的 main bundle + 共用 `zh-TW` chunk）。
- `cargo clippy -- -D warnings`：通過。
- 手動：三 app dropdown 切換 zh-TW / zh-CN / en，UI chrome 即時換語；Overlay 切英文後 BD Manager 仍維持 zh-TW（驗證獨立性）；Overlay catalog data locale 切換不影響 UI 文字（解耦）。
- 手動：以未填 key 的 namespace 切換時，console / appLog 出現 `i18n.missingKey` 警告，畫面 fallback 至 zh-TW；zh-TW 也缺時 fallback 至 en。

### Log 觀察方式

- `logs/overlay.log`、`logs/bd-manager.log`、`logs/catalog-dev.log`：搜 `i18n.init.ready` / `i18n.language.changed` / `i18n.missingKey` 三個訊息名稱。
- Rust：`save_settings` / `save_bd_manager_settings` / `save_catalog_dev_settings` 各自的 info 行，包含新的 `language=…`。

### 未解問題 / 後續

- `scripts/i18n/generate_zh_cn.mjs`（OpenCC batch 腳本）尚未實作；本次 zh-CN baseline 由 agent 手動產生並對照常用詞表；下個改動再補腳本即可。
- `characterOptions.ts` 的 class / ascendancy 名稱目前以原值作為 i18n key；後續若需要切換 build schema 命名（例：英文 key），再開新 task。
- BD Manager / Catalog Dev 後續若新增 UI chrome strings，需同時更新三語 resource（zh-TW first，再對照產 zh-CN / en）。

