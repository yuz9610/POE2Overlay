# 架構與開發指南

> **文檔目的**：本文件是專案技術架構的單一真相來源，維護技術棧、目錄、資料流、IPC、資料檔 ownership 與常見修改入口。  
> **不負責**：玩家操作教學請看 [USER_GUIDE.md](./USER_GUIDE.md)；idea/task/sprint/commit 流程請看 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)。

**給 fork 本專案、改程式、或排查 bug 的開發者。** 內容與 AI agent 共用同一份文件；若你剛加入，建議先讀 [docs/README.md](./README.md) 確認自己該看哪幾章。

本文件說明技術棧、目錄結構、執行期資料流、IPC 契約與常見修改入口。

| 其他角色 | 請讀 |
|----------|------|
| 玩家／使用者 | [USER_GUIDE.md](./USER_GUIDE.md) |
| 只改 BD JSON | [BUILD_JSON.md](./BUILD_JSON.md)（schema）、[CREATE_BUILD.md](./CREATE_BUILD.md)（AI 生成） |
| 改含中文的檔案 | [ENCODING.md](./ENCODING.md) |

---

## 專案目的

桌面 **透明 overlay**，讀取 Path of Exile 2 的 `Client.txt`，解析區域切換與角色等級，顯示：

- 區域提示與獎勵（`data/catalog.db` schema 1.0；areas 結構基準為 `data/areasInfo_zh-TW.json`）
- 可選 BD 卡片（裝備、技能、轉換、天賦、收集任務）— **只讀** `data/build/*.json`，依 Profile 綁定的 `buildFile` 載入
- 藥劑／技能寶石等級提醒
- 多角色 profile 與進度持久化

另有獨立 **PoE2 BD Manager**（第二 exe）：一般桌面視窗，瀏覽／編輯 build JSON；以及 **PoE2 Catalog Dev**（第三 exe）：**catalog 運營維護控制台**（瀏覽 `catalog.db`、觸發 poe2db pipeline、檢視 `data/stage/` 各步產物；後續擴充 clean / generate / diff / edit / publish）。三者 **共用同一 `data/` 目錄**。BD Manager IA 見 [sprints/Sprint 1/I002-01-bd-management-ia.md](./sprints/Sprint%201/I002-01-bd-management-ia.md)。

**全部在本機執行**，Rust 層無 HTTP／shell 呼叫。

---

## 技術棧

| 層 | 技術 | 版本／備註 |
|----|------|------------|
| 殼層 | Tauri 2 | tray、frameless 透明視窗、IPC |
| 後端 | Rust 2021 | `src-tauri/src/` |
| 前端 | React 19 + TypeScript 5.8 | `src/` |
| 打包 | Vite 6 | dev server `localhost:1420` |
| 資料 | JSON（UTF-8 無 BOM） | `data/` |
| 腳本 | Node `.mjs`、PowerShell 7+ | `scripts/` |

**Rust 主要依賴**：`serde`/`serde_json`、`regex`、`chrono`、`notify`（build 目錄監聽）、`sysinfo`（Dev CPU/RAM）。

**平台**：以 Windows 為主（Alt 鍵切換鼠標穿透、`npm.cmd`、MSVC 工具鏈）。

---

## 多應用架構（Overlay + BD Manager + Catalog Dev）

| 應用 | 可執行檔（目標） | 視窗 | 寫 `data/build/` | 選「目前角色用哪份 BD」 |
|------|------------------|------|------------------|-------------------------|
| **PoE2 Area Overlay** | 現有 overlay exe | 透明、穿透、可置頂 | **否（只讀）** | **否** → `profile.buildFile`（I008-02 設定頁） |
| **PoE2 BD Manager** | `poe2-bd-manager.exe`（I002-02） | 一般桌面視窗 | **是** | **否** |
| **PoE2 Catalog Dev** | `poe2-catalog-dev.exe` | 一般桌面視窗 | 否 | 否（**例外**：可 spawn 本機 `pwsh` 跑 poe2db pipeline；見下） |

- **共用 `data/`**：各進程皆透過 `paths.rs` 解析同一目錄（exe 同級或 dev 時 `./data`）。
- **共用 Rust library**：`poe2_area_overlay_lib` 提供 catalog、`list_build_files`、`load_build_info`、`save_build_info`（I002-04）等；BD Manager 與 Catalog Dev 註冊子集 IPC（含 catalog 查詢）。
- **共用 catalog 讀取層**：Overlay、BD Manager 用 `storage::read_areas_catalog()` / `bd_catalog::load_areas_catalog_summary()` 從 `catalog.db` schema 1.0 的 `catalog_area_*` + `catalog_localized_text` 讀 areas；**Catalog Dev** 也透過 `catalog_dev_browse.rs` 讀同一套 schema 1.0（areas stable-id tables / gems / item_bases / modifiers + localized text）；前端共用 `src/api/tauri.ts` 與 `src/types.ts`。
- **跨進程同步**：BD Manager 存檔後，Overlay 的 `build_watcher` 可 emit `build-changed`，使正在使用該檔的 profile 重載 build 與 area hints。BD Manager 進程在啟動時亦會啟動 `build_watcher`（僅用於 emit `build-files-changed` 供列表刷新與詳情 `diskUpdated` 偵測；不 emit `build-changed`）。
- **Catalog Dev 維護控制台**：`src-catalog-dev/` 提供 **四 domain 瀏覽**（areas / skills / item-bases / modifiers，右上角全域 locale 切換）與 **資料管理** 面板。資料管理各 tab 不再各自提供 locale selector 或手動重新載入；pipeline 產物只由 Catalog Dev 讀寫，action 完成後自動 refresh。新資料流程命名為 **抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布**：所有中間產物放在 `data/stage/`；生成步只寫候選 DB（固定 `data/stage/catalog.db`），**不 replace** runtime `data/catalog.db`；生成 areas 時以 `areasInfo_zh-TW.json` 為結構基準寫入 `catalog_area_sections` / `catalog_area_entries` / `catalog_area_rewards`，嘗試讀 `areasInfo_zh-CN.json` / `areasInfo_en.json`，缺檔或缺 id 則在 `catalog_localized_text` 寫入空字串；candidate DB 不再支援 legacy area tables fallback；對比只比較候選 DB 與既有 `data/catalog.db`，不直接比較 raw / cleaned JSON；清理結果只提供 report / diagnostics，**不作 gate**；候選 DB 可在 Catalog Dev 內編輯；發布時先把現有 `data/catalog.db` 移動為 `data/stage/catalog.db.backup`，再用 `data/stage/catalog.db` 覆蓋 runtime DB。現有 runner / IPC 名稱可逐步沿用或改名，但 UI 與文檔語意以這套流程為準。Overlay / BD Manager **仍禁止** HTTP／shell。
- **前端分離**：Overlay 用 `index.html` + `src/`；BD Manager 用 `bd-manager.html` + `src-bd-manager/`；Catalog Dev 用 `catalog-dev.html` + `src-catalog-dev/`。三者共用 `src/api/tauri.ts`、`src/types.ts`。**勿**與 `useOverlayData.buildInfo` 共用編輯 state。

### 開發同啟

```pwsh
npm.cmd run tauri -- dev
# Vite（一次）+ Overlay + BD Manager + Catalog Dev 三個 Tauri 進程

npm.cmd run tauri -- dev --target overlay
npm.cmd run tauri -- dev --target bd-manager
npm.cmd run tauri -- dev --target catalog-dev
npm.cmd run tauri -- dev --target all
```

**Dev 編排**（`scripts/dev/tauri-dev-dual.mjs`）：以 Node 直接啟動 Vite（`vite/bin/vite.js`）與 `@tauri-apps/cli`（避免 Windows 上 `spawn npm.cmd` 的 EINVAL）；Vite 就緒後以 `--no-dev-server` 啟動指定 target。未指定 `--target` 時預設 `all`，並行 `cargo run --bin poe2-area-overlay`、`--bin poe2-bd-manager`、`--bin poe2-catalog-dev`。三份 `tauri.conf` 的 `beforeDevCommand` 為空（Vite 由編排腳本統一啟動）。

### 發佈打包

```pwsh
npm.cmd run tauri -- build
# 前端 Vite 多入口 + 三次 tauri build --no-bundle（每個 binary 獨立 CARGO_TARGET_DIR）
```

便攜 ZIP：`pwsh -File scripts/build_portable_zip.ps1` → `release/PoE2-Overlay-Suite-<version>-win64/`（三 exe + `data/`，含 `catalog.db`；不含 `settings.json`、`profile/*.json`）。

### BD Manager 界面（IA 摘要）

1. **列表**（I002-03 / I002-05）：`src-bd-manager/useBuildList.ts` + `BuildListView.tsx` 顯示 `data/build/*.json` 縮略（name、檔名、職業、tags、來源、語言／版本）；單檔載入失敗仍列出行並標記錯誤；空目錄顯示 `noBuildsInData`；訂閱 `build-files-changed` 自動重新整理。`buildStateLabels.ts` 對齊 I002-01 taxonomy 文案。
2. **詳情／編輯**（I002-04 / I002-05）：點列表進入 `BuildDetailView.tsx`；`useBuildEditor.ts` 載入／儲存（`ensureSupportedBuild` / `prepareBuildForSave`）；載入失敗專用面板；儲存失敗保留 draft 並可重試；外部改檔時 `diskUpdated` 提示（有未存編輯 warn + 重新載入／保留；無未存則自動同步）。結構化表單編輯核心欄位（`name`、`overview`、`character`、`tags`、`source`、`stages` 內 `skillLinks`／`mainSkillRefs`／`gear`、`extraHints`（`areaRef`））；`id`／`gameVersion` 唯讀；`save_build_info` 寫回 JSON（pretty-print、UTF-8 無 BOM、LF、`schemaVersion: "1.0"`（I030-09 起 runtime 1.0-only））。Catalog 聯動：`load_areas_catalog_summary`、`load_gear_catalog`、`load_gem_data`；stages 以 **分頁** 編輯，每 stage 含技能連結、**此階段 transition**（`StageSkillTransitionSection`：依 `lv{n}` 分桶，bucket 內 gem chip 可 pointer 拖拽排序）與裝備計畫（可「與上一階段相同」）。裝備計畫詞綴以 `AffixChain` 水平 chip 為 SOT，**pointer 拖拽**排序（`useDragReorder`；Tauri WebView2 不用 HTML5 DnD）；可用 `upgradeByAffix` 指定「升級依據」詞綴。Draft detail 可呼叫 `convert_build_draft` 將 `draft-1` 依 `catalog.db` 轉成 1.0 candidate（含 Mobalytics 詞綴簡寫 → `affix_shorthand` pseudo），顯示 matched / low-confidence / unmatched diagnostics；`publish_converted_build` 在 Rust 端驗證所有 refs 存在於 catalog 後才寫入 `data/build/`。

---

## 目錄地圖

Repo 依 **7 層** 劃分（多 app 後）：

```
POE2Overlay/
├── index.html                 # Overlay Vite 入口
├── bd-manager.html            # BD Manager Vite 入口
├── catalog-dev.html           # Catalog Dev Vite 入口
│
├── src/                       # 【Overlay 前端】cards、reminders、components、app/
│   ├── api/tauri.ts           # 【共用】invoke / listen（三 app 皆用）
│   ├── types.ts               # 【共用】TS 型別
│   └── …
├── src-bd-manager/            # 【BD Manager 前端】列表 + 詳情／編輯（useBuildList、BuildListView、useBuildEditor、BuildDetailView、BuildDetailForms）
├── src-catalog-dev/           # 【Catalog Dev 前端】catalog.db 全 domain 瀏覽 + pipeline
│
├── src-tauri/
│   ├── Cargo.toml             # [[bin]] poe2-area-overlay + poe2-bd-manager + poe2-catalog-dev
│   ├── tauri.conf.json        # Overlay：透明、tray、穿透
│   ├── tauri.bd-manager.conf.json
│   ├── tauri.catalog-dev.conf.json
│   ├── capabilities/
│   │   ├── default.json       # Overlay
│   │   ├── bd-manager.json
│   │   └── catalog-dev.json
│   └── src/
│       ├── main.rs            # → run_overlay()
│       ├── bd_manager_main.rs # → run_bd_manager()
│       ├── catalog_dev_main.rs # → run_catalog_dev()
│       ├── lib.rs             # 共用 IPC + 三套 run()
│       └── *.rs               # watcher 等 Overlay 專用；build_data、paths 共用
│
├── data/                      # 【執行期資料】三 exe 共用（exe 同級或 dev ./data）
├── scripts/
│   ├── dev/                   # tauri-cli.mjs、tauri-dev-dual.mjs
│   ├── build/                 # tauri-build-dual.mjs
│   └── build_portable_zip.ps1
├── logs/                      # overlay.log、bd_manager.log（gitignore）
├── docs/
└── release/                   # 便攜包產物（gitignore）
```

### 模組歸屬

| 路徑 | Overlay | BD Manager | Catalog Dev |
|------|---------|------------|-------------|
| `src/` UI | ✓ | ✗ | ✗ |
| `src-bd-manager/` | ✗ | ✓ | ✗ |
| `src-catalog-dev/` | ✗ | ✗ | ✓ |
| `src/api/`、`types.ts` | ✓ | ✓ | ✓ |
| `watcher.rs`、tray、hotkey | ✓ | ✗ | ✗ |
| `bd_catalog.rs`、`storage/catalog/`、`paths.rs` | ✓ | ✓ | ✓ |
| `build_data.rs` | ✓ | ✓ | ✗ |

---

## Locale 架構（I030）

多語言架構的單一真相來源是 [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)。本節只保留系統摘要。

| 主題 | 決策 |
|------|------|
| Domain data localization | areas、catalog、skills、item bases、modifiers、build catalog references 走 **shared locale resolver**，Rust / TS 對齊語意 |
| UI chrome i18n | 固定 UI 文案另由 I030-08 處理；未來可評估 `i18next` / `react-i18next`，但不承載 catalog/build domain data |
| Locale v1 | `zh-TW`、`zh-CN`、`en` |
| Runtime default | 未設定時 default `zh-TW`；I030 v1 暫不自動採用 OS locale |
| `Client.txt` identity | `Client.txt` area name 是 lookup alias；catalog 需支援 `zh-CN` / `zh-TW` / `en` aliases 對應 stable area id |
| Overlay 寫入 | 正常模式只讀；dev mode area card edit 是 area catalog 寫入例外 |
| Build JSON | 只有來自 catalog 的資料透過 catalog reference 做多語顯示；`schemaVersion "1.0"` 為 runtime 唯一支援版本（`gemRefs`、`baseRefs`、`areaRef`、`mainSkillRefs`、`gear[].upgradeByAffix`）；v2 自 I030-09 起 runtime 不再讀取；schema 見 [BUILD_JSON.md](./BUILD_JSON.md) |

Task ownership：

| Task | 責任 |
|------|------|
| I030-01 | 本節與 [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md) 的架構決策 |
| I030-02 | [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)：areas、Client.txt aliases、rewards、skills、bases、modifiers 等 catalog 多語 schema |
| I030-04 | Catalog locale 讀取與顯示（Overlay / BD Manager / Catalog Dev）+ Settings UI locale 下拉（zh-TW / zh-CN / en）+ locale 切換 reload（save_settings 偵測 + pply_locale_change 重建 loader / 
eload_area_hints / emit locale-changed）。BD Manager load_gear_catalog / load_modifier_families legacy JSON path 仍為 zh-TW，留給後續 task 切換至 catalog.db |
| I030-07 | Build JSON catalog-reference schema（[BUILD_JSON.md § 1.0 Schema](./BUILD_JSON.md#build-json-10-schema)） |
| I030-08 | UI chrome i18n（react-i18next；三 binary 各自獨立 i18next instance；Overlay 與 Catalog Dev 將 `locale`（catalog data）與 UI i18n 合併為單一 dropdown，label 依語系顯示為「語言／语言／Language」；BD Manager 只控 UI；resources 在 `src/i18n/{shared,overlay,bd-manager,catalog-dev}/{zh-TW,zh-CN,en}.ts`） |
| I030-09 | Build JSON 1.0 runtime 讀取 + v2 → 1.0 migration（從 I030-07 schema contract 實作） |

### Rust 模組對照

| 模組 | 職責 |
|------|------|
| `watcher.rs` | 背景 thread 輪詢 `Client.txt`，emit 區域／角色事件 |
| `log_parser.rs` | 正則解析 `[SCENE] Set Source`、等級、生成區域等 |
| `log_tail.rs` | 檔案 tail 與冷啟動 snapshot（含**末行無換行**的 partial buffer，避免漏讀最新 `[SCENE]`） |
| `area_hints.rs` | 載入 `data/catalog.db` areas + build 覆寫 + 熱重載 |
| `build_data.rs` | 讀取 `data/build/*.json` → `BuildInfo` |
| `build_watcher.rs` | `notify` 監聽 build 目錄變更 |
| `profiles.rs` | `data/profile/` 多角色、收集任務完成、提醒 dismiss |
| `settings.rs` | `data/settings.json`、自動偵測 Client.txt 路徑 |
| `paths.rs` | 解析 `data/` 目錄（repo / 相對 / exe 同級） |
| `app_log.rs` | 應用 log：`logs/overlay.log`（Overlay）、`logs/bd_manager.log`（BD Manager）、`logs/catalog_dev.log`（Catalog Dev） |
| `collection_tasks.rs` | priority `M`（Must）獎勵 → 收集卡片可勾選清單 |
| `flask_reminders.rs` / `gem_reminders.rs` | 靜態提醒配置 |
| `gem_data.rs` / `item_mod_data.rs` | 技能索引、裝備詞綴建議 |
| `sync_util.rs` | Mutex/RwLock poison 恢復（`into_inner`） |
| `process_stats.rs` | Dev 模式程序 CPU/RAM |

### 前端狀態（無 Redux / Context）

| 位置 | 內容 |
|------|------|
| `useOverlayData` | settings、area、build、character、profiles、reminder 配置、watcher 狀態、`watcherStartError`、session 區域／角色事件、`watcherStatusView`、`clientTxtHealth`；**唯一** `collection-tasks-changed` 訂閱；`load_build_info` 後 **`ensureSupportedBuild`**（1.0-only；拒絕 `schemaVersion != "1.0"`，錯誤寫入 `appLog.warn`） |
| `watcherStatusView.ts` | 依 I001 taxonomy 推導內部 watcher view model；`deriveClientTxtHealth` 提供玩家可見紅／黃／綠 health 文案；監聽中若超過 60s 無**任何新 tailed 日誌行**則降為黃燈（`CLIENT_TXT_LOG_STALE_MS`，由 `client-txt-activity` 更新） |
| `App.tsx` walkthrough | 無 `settings.json`（`settingsFileMissing`）或設定頁 **重新查看功能引導**（`walkthroughReplay`）時進入 13 步旁注；完成寫入 `settings.json`。頂欄 **×** → `quit_application` 退出進程；**─** → 浮球 compact |
| `App.tsx` compact toast | `isCompact` 時消費 `lastArea`；`buildCompactAreaToast` 組裝 hint、extraHint、`displayableRewards`；依 settings 與 `showWhenNoHint` 決定是否顯示；**`overlayWindowLayout/`** 量測 toast 並展開視窗（`compact-hint`）；`floatingHintLayout.ts` 四角 placement；**Alt+Ctrl 拖曳**移動視窗／浮球、**Alt+點擊**還原浮球；完整 overlay 展開時抑制 toast |
| `overlayWindowLayout/` | **Overlay 視窗 sizing 統一入口**：`collectLayoutEnvironment`（`scaleFactor` + work area）→ DOM 量測 → `resolveWindowFrame`（logical↔physical、max 寬 25%／高 90% work area）→ `applyOverlayWindowLayout`。模式：`overlay`／`overlay-settings`／`overlay-walkthrough`／`compact-ball`／`compact-hint`。日常 overlay **僅在智能 resize 開啟**時自動長高視窗；啟動時 `startup-normalize` 僅抬升極端過小持久化 frame。Rust `window_state.rs` 以 `scale_factor()` 對齊 physical 下限 |
| `floatingHintLayout.ts` | 浮球 hint placement 與 expand/collapse 幾何；toast 尺寸 clamp；`clampFrameToWorkArea`；`nudgeOverlayWindowIntoWorkArea`（拖曳結束後依 `currentMonitor` work area 貼邊） |
| `window_state.rs` | 持久化 frame normalize（`apply_window_frame` 時全框入 work area）；compact ball 持久化以 `scale_factor` 判定 ball 尺寸 |
| `CompactAreaToastView.tsx` | 浮球換區 hint 內容（hint → extraHint → rewards；顯示與 offscreen 量測共用）；rewards 復用 `rewardDisplay.ts` |
| `src/shared/appLog.ts` | **统一前端 file log**：`appLog.*(target, event, payload?)` → IPC `trace_app_log`；`traceOverlayWindowSnapshot` → Rust window snapshot |
| `overlayDevLog.ts` | Dev 面板 Overlay 分欄的 tail 緩衝 |
| `src/i18n/` | UI chrome i18n（`react-i18next`）；`createI18nInstance(binary, lng, resources)` 為每 binary 建立隔離 `i18next` instance（避免跨 app 污染）；`setI18nLanguage(i18n, lng)` 切換並寫 `appLog.info("i18n.language.changed", …)`；`missingKey` handler 寫 `appLog.warn("i18n.missingKey", …)`；fallback 鏈 `<選擇> → zh-TW → en → key`；Overlay 與 Catalog Dev 的 UI dropdown 同時驅動 catalog data locale（合併為單一設定）；resources 由 `src/i18n/{shared,overlay,bd-manager,catalog-dev}/{zh-TW,zh-CN,en}.ts` 提供，dropdown label key `language.label` 依語系顯示為「語言／语言／Language」 |
| `ClientTxtHealthIndicator.tsx` | Overlay header 狀態燈；紅燈可點擊開啟設定 |
| `WatcherStatusSection.tsx` | 設定頁 Client.txt 連線狀態診斷（healthy 極簡、problem 顯示可行動原因） |
| `useCollectionTaskSync` | 將收集任務完成狀態同步到 `lastArea.rewards` |
| `useCardStack` | 卡片折疊、高度、`localStorage` 面板布局（`src/cards/storage.ts`） |
| `BuildEquipmentCard` | 依 `currentStage` + `gearPlansForStage`（`buildSchema.ts`）解析 `stages[].gear`／`gearSameAsPrevious`；詞綴標籤與 BD Manager 共用 `src/shared/buildDisplay`（`formatGearAffixLabel` + `load_gear_catalog`）；裝備標題預設顯示依角色等級解析的 `baseRefs`，若 gear 設定 `upgradeByAffix` 則改顯示該詞綴；**首次**無 visibility 記錄時預設展開全部 gear slot；`onContentLayoutChange` 觸發 panel refit |
| `BuildTransitionCard` | 讀 **當前 stage** 的 `transition`（`resolveDisplayTransitionForStage` + 共用 `StageTransitionContent`）；**無** skillLinks diff fallback；缺結構化 transition → `appLog.warn("overlay-transition", …)` + `cards.transition.missing` |
| `useReminders` | 依角色等級計算 active 提醒 |

靜態配置（gem reminders 等）在 `useOverlayData` 啟動時載入一次，經 props 傳入子元件，避免重複 `invoke`。

---

## 執行期資料流

```mermaid
flowchart LR
  ClientTxt["Client.txt"]
  Watcher["watcher.rs"]
  Parser["log_parser.rs"]
  Hints["area_hints.rs"]
  Profiles["profiles.rs"]
  IPC["Tauri events"]
  UI["useOverlayData → React"]

  ClientTxt --> Watcher
  Watcher --> Parser
  Parser --> Watcher
  Watcher --> Hints
  Watcher --> Profiles
  Watcher --> IPC
  Hints --> IPC
  IPC --> UI
  UI -->|"invoke commands"| Profiles
  UI --> Hints
```

1. 用戶在設定中指定 `Client.txt` → `start_watcher` 啟動背景 thread（400ms 輪詢 tail）。
2. 新日誌行 → `parse_scene_source` / `parse_character_level` 等。
3. 區域變更 → `build_area_event`（合併 hints + Must 收集任務）→ emit `area-changed`；若區域名不在 `catalog.db` areas 目錄中，`watcher` 以 **ERROR** 記錄 `area not found in catalog.db areas: …`。
4. 前端 `useOverlayData` 更新 `lastArea`，CardStack 渲染區域／Build 卡片。
5. `data/build/` 或 `data/catalog.db` 變更 → 熱重載（watcher 迴圈或 `notify`）→ 再次 emit。

**區域名匹配**：`catalog_localized_text.resource = areas` 的 `zh-TW` name 與 build 覆寫中的名稱必須與日誌 `[SCENE] Set Source [區域名]` **UTF-8 位元組一致**。

---

## IPC 契約

前端封裝於 `src/api/tauri.ts`。Rust 命令定義於 `src-tauri/src/lib.rs`。

### Commands（`invoke`）

| 命令 | 用途 |
|------|------|
| `quit_application` | 頂欄 **×** 退出進程（保存視窗狀態後 `app.exit`） |
| `settings_file_exists` | 是否已有 `data/settings.json`（**首次** walkthrough 觸發；不含 Dev 模式每次啟動） |
| `load_settings` / `save_settings` | 讀寫 **`config/overlay-settings.json`**（首次啟動由 Rust 從舊 `data/settings.json` 自動 migrate；含 `overlayHotkeyEnabled`、`overlayHotkey`、浮球換區 hint 設定、統一 `locale`（同時驅動 catalog data 與 UI i18n）） |
| `load_bd_manager_settings` / `save_bd_manager_settings` | 讀寫 `config/bd-manager-settings.json`（目前僅 UI `language`） |
| `load_catalog_dev_settings` / `save_catalog_dev_settings` | 讀寫 `config/catalog-dev-settings.json`（目前僅 UI `language`） |
| `set_walkthrough_session_active` | 引導進行中為 true 時，Rust 略過 resize debounce 寫入 `window_state` / `compact_ball_state` |
| `cancel_pending_window_state_saves` | 作廢尚未執行的 debounced 視窗 geometry 寫入（引導結束 restore 後避免舊 seq 覆蓋） |
| `persist_overlay_window_state` | 依目前模式將視窗 frame 寫入 settings |
| `trace_app_log` | 前端统一 file log：`level` + `target` + `event` + 可选 JSON `payload` → 对应 binary 的 log 文件 |
| `trace_window_layout_snapshot` | Rust 读目前外框／work area／scale／是否浮球 → `overlay.log`（target `overlay-rust-window`） |
| `get_overlay_hotkey_status` / `reapply_overlay_hotkey` | 查詢 global 熱鍵註冊狀態；手動重試 register |
| `load_character` / `list_profiles` / `switch_profile` / `set_active_profile_build_file` | 角色與 profile；`ProfilesState` 含 `activeBuildFile` |
| `detect_client_txt` | 自動偵測 PoE2 日誌路徑 |
| `pick_client_txt_path` | Overlay 設定：**瀏覽…** 原生選檔（`rfd`，`.txt`） |
| `list_build_files` / `load_build_info` / `save_build_info` | BD 列表、讀取、寫回（`save_build_info` 主要供 BD Manager） |
| `list_build_drafts` / `load_build_draft` / `save_build_draft` / `import_build_json` / `pick_and_import_build_json` | BD Manager：draft 列表／讀寫；**Import**（原生檔案選擇 → draft-1 校驗並寫入 `.drafts/` 後刪除來源檔；published 1.0 → `data/build/`） |
| `convert_build_draft` / `publish_converted_build` | BD Manager：讀 `.drafts/<id>.json`，以 `catalog.db` 匹配 gems / item bases / **affix templates**（`AffixTemplateIndex` + `templatize_mod_text`）/ areas 產生 Build JSON 1.0 candidate 與 diagnostics；匹配 locale = 草稿 `language`；candidate `template` 對齊 BD Manager UI locale（`areas_loader_locale`）。**ad-hoc-016**：`resolve_category_slug_from_hint`、`parse_source_type`；diagnostics 含 `categorySlugSource`、`sourceTypeUnresolved`、`upgradeTargetUnresolved`；低信心詞綴 `templateMatchPending`（發布前剝離）。Draft UI：`ConversionIssueSummary`、`ConversionDiagnosticsProvider`、`resolveAffixPickerOption`（同 family 多模板消歧）。發布驗證 catalog refs 後寫入 `data/build/<id>.json` |
| `load_catalog_dev_browse_summary` / `load_catalog_dev_browse_detail` | **Catalog Dev only**：讀 runtime 或 candidate `catalog.db`（domains: areas/skills/item-bases/modifiers；areas 讀 schema 1.0 `catalog_area_*` + `catalog_localized_text.resource = areas`，不 fallback legacy area tables）。Modifiers 樹自 I032-04 follow-up 3 起為 3 層 `group → category → 「{source} {generation}」`，葉節點 = `templatize(mod_text)` 詞綴（將每筆 `mod_text` 內所有 `(N-N)` 範圍與裸數字統一替換為 `#`），同範本的所有 tier 在 detail view 以 `tier1` / `tier2` / … 欄位展開為階梯；例：`單手武器 → 法杖 → 基礎 前綴 → "#% 法術傷害提高"`。`source_type` 的中／英標籤由 Rust 常數 `source_type_label` 提供（DB 無對應 i18n 字串）；同範本可跨多個 `mod_families`（在 detail 的 `modFamilies` 欄位列出）。`entry.id` 仍維持 4 段 `category_slug|mod_families|tier_number|generation_type_id`（代表 row 為該桶最小 `tier_number`），保持與既有 detail 載入路徑相容 |
| `load_areas_catalog_summary` / `load_gear_catalog` | BD Manager（及 Overlay 輔助）：legacy areas / 裝備 catalog。`load_gear_catalog` 自 I032-04 follow-up 起以積定 `categorySlug`（poe2db page slug，例如 `Bows`、`Body_Armours`）為 SOT 對應 slot / bases / affixes，並補上 `body` / `helm` 槽位；slot 分派改為 slug-only（不再依賴 zh-TW 字面 fallback），跨 locale 不會掉資料。I032-04 follow-up 2 起 `GearAffixOption` 帶 `sourceType`；BD Manager 只暴露 normal / essence / perfect_essence（`BD_MANAGER_MODIFIER_SOURCES`），`desecrated` 在後端先過濾，前端不出現於詞綴 sub-tab。follow-up 4 起去重 key 進一步包含 `templatize(mod_text)` （與 `catalog_dev_browse::browse_modifiers` 共用 `templatize_mod_text` 純函式），讓同 `modFamily` 但 `mod_text` 不同的詞綴模板（如 Wand `WeaponDamageTypePrefix` 展開為 `#% 增加法術傷害` / `#% 增加火焰傷害` ⋯⋯）各自成為獨立 picker option；`GearAffixOption` 多帶 `template` 欄位、`BuildGearAffix` 多帶可選 `template?` 欄位 （locale-stable 詞綴 identity，1.0 build 無此欄位時 BD picker 以 `modFamily` 一對一 fallback）。follow-up 7：核心 modifier row 讀取統一搬到 `storage::catalog::sqlite::modifier_query`（`ModifierRow` + `read_modifier_rows` + `templatize_mod_text` / `normalize_generation_type_id` / `base_category_slug` / `extract_attribute_code` / `attribute_code_rank`），`bd_catalog` 與 `catalog_dev_browse` 共用；`affix_options_by_category` 同時實作 **source-priority 去重**（`normal > essence > perfect_essence`：同 `(base_slug, generation_type, template)` 優先保留 normal）與 **attribute_codes 顯示用標籤**（`GearAffixOption.attributeCodes: string[]`，列出該詞綴所及的屬性 variant，例如 `[力, 力敏, 力智]`；當 bucket 覆蓋 base 的所有 attribute variant 時自動省略）；attribute_codes **永不寫入** `BuildGearAffix`，純粹給 BD Manager picker label 用，前端透過 `gear.attributeCode.*` i18n 渲染；同時 BD Manager `MultiSelect` 已選 chip 支援 HTML5 native drag-and-drop 排序，順序以原序寫回 `BuildGearAffix.affixes` 陣列 |
| `start_catalog_fetch` / `stop_catalog_fetch` / `clear_poe2db_staging` / `get_catalog_fetch_status` / `get_catalog_fetch_manifest` / `get_catalog_fetch_run` / `get_catalog_fetch_events` / `list_poe2db_staging_domains` | **Catalog Dev only**：資料管理 **抓取**。背景 thread 觸發 poe2db fetch（`start_catalog_fetch` 接受 `{ smoke, retryFailed?, domains?, locales? }`；`retryFailed` 只重試 `fetch-events.json` 中失敗項，累計數字寫入 `fetch-run.json`）；產物歸檔到 `data/stage/fetch/`；與其他 pipeline job 互斥 |
| `start_catalog_process` / `clear_poe2db_normalized` / `get_catalog_process_status` / `get_catalog_validation_summary` / `list_poe2db_normalized_domains` | **Catalog Dev only**：資料管理 **清理**。讀抓取產物後輸出 cleaned records、manifest、validation summary 到 `data/stage/clean/`；清理 report 只供診斷與後續生成參考，**不作 gate**；與其他 pipeline job 互斥 |
| `start_catalog_diff` / `clear_poe2db_diff` / `get_catalog_diff_status` / `get_catalog_diff_report` | **Catalog Dev only**：資料管理 **DB 對比**。只比較候選 DB（`data/stage/catalog.db`）與既有 runtime `data/catalog.db`；輸出 `data/stage/diff/diff-report.json`；event `catalog-diff-status-changed`；與其他 pipeline job 互斥 |
| `start_catalog_import` / `clear_poe2db_import` / `get_catalog_import_status` / `get_catalog_import_report` | **Catalog Dev only**：資料管理 **生成候選 DB / 發布** 的 transitional IPC。生成階段把 cleaned records 轉成 staging JSON 並寫入候選 DB（`data/stage/catalog.db`），**不修改** runtime `data/catalog.db`；`publish: true` 時先把 `data/catalog.db` 移動為 `data/stage/catalog.db.backup`，再用 `data/stage/catalog.db` 覆蓋 runtime DB；event `catalog-import-status-changed` 後續可改名為 publish/generate 狀態事件 |
| `load_flask_reminders` / `load_gem_reminders` / `load_gem_data` | 靜態提醒與寶石資料 |
| `get_equipment_recommendation` | 裝備底材／詞綴建議 |
| `reload_area_hints` | 依 build 檔重載 area hints |
| `save_area_catalog_dev_edit` | Overlay dev mode + `zh-TW` authoring helper：區域卡可寫回 `data/areasInfo_zh-TW.json`（map hint/rewards；town 寫上一張 map 的 `townHint` / town rewards），**不重建或發布 `data/catalog.db`**；runtime 區域卡仍只讀 catalog.db，因此保存後不要求立即反映到當前 DB |
| `start_watcher` / `stop_watcher` | Client.txt 監聽（`path`, `devMode`） |
| `start_build_watcher` / `stop_build_watcher` / `set_active_build_watch` | build 目錄監聽 |
| `list_collection_tasks` / `set_collection_task_completed` | 收集任務（Must） |
| `get_dismissed_reminders` / `dismiss_flask_reminder` / `dismiss_gem_reminder` | 提醒 dismiss 持久化 |
| `get_process_stats` | Dev 面板 CPU/RAM |

### Events（`listen`）

| 事件 | 觸發時機 | 主要消費者 |
|------|----------|------------|
| `area-changed` | 進入新區域 | `useOverlayData` | payload 含 `area`、`hint`、`rewards`、`hasCustomHint`、`isTown`、`previousMap`（town 時上一張 map）、`catalogEditMapName`（dev 編輯目標 map） |
| `character-changed` | 日誌解析到新等級 | `useOverlayData` |
| `profile-changed` | 換角／sync profile | `useOverlayData` |
| `collection-tasks-changed` | 收集任務完成變更 | `useOverlayData`（→ `collectionTasksRevision`） |
| `locale-changed` | `AppSettings.locale` 變更後、`apply_locale_change` 完成 | `useOverlayData`（重新觸發 `applyEffectiveBuild`） |
| `watcher-status` | 監聽 running/retrying | `useOverlayData` |
| `client-log-line` | `devMode` 下原始日誌行 | DevPanel |
| `client-txt-activity` | 每讀到一筆新 tailed Client.txt 行（任意內容） | `useOverlayData`（健康狀態燈過期判斷） |
| `build-changed` / `build-files-changed` | build JSON 變更 | Overlay：`useOverlayData`；BD Manager：`useBuildList`、`useBuildEditor`（`diskUpdated`） |
| `catalog-fetch-status-changed` | Catalog Dev poe2db fetch 進度更新 | `src-catalog-dev/pipeline/PipelinePanel.tsx` |
| `overlay-hotkey-visible` | F6 顯示 overlay；payload `{ compact }` 同步前端模式 | `App.tsx` |
| `overlay-hotkey-status-changed` | 熱鍵 register 結果變更 | `useOverlayData` |

### 視窗 API（非 invoke）

`getCurrentWindow()`：hide、drag、resize、position——見 `tauri.ts` 底部。

---

## 資料檔與讀取模組

### Storage 抽象（`src-tauri/src/storage/`）

僅 **Catalog**（讀多寫少的遊戲資料）走可替換後端；其餘使用者 JSON **維持各模組直接 `fs` + `serde_json`**，避免 DB 遷移阻塞設定／角色／BD 功能開發。

| 範圍 | 介面 | 現行實作 | 讀取方 |
|------|------|----------|--------|
| Catalog | [`CatalogStore`](../src-tauri/src/storage/catalog/store.rs) + [`CatalogResource`](../src-tauri/src/storage/catalog/resource.rs) | `data/catalog.db`（Catalog Dev pipeline 發布） | `gem_data`、`item_mod_data`、`flask_reminders`、`gem_reminders` |
| Areas 目錄（合併 season rewards） | [`read_areas_catalog`](../src-tauri/src/storage/mod.rs) + [`AreasCatalog`](../src-tauri/src/storage/catalog/areas_model.rs) | `data/catalog.db` areas 表 | `area_hints` |
| 使用者 JSON | 無 trait | 各模組 + `paths.rs` | `settings`、`profiles`、`build_data`；`area_hints` 讀 build 覆寫亦直接讀 `data/build/` |

`catalog.db` 表結構以 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md) 為準；啟用與驗證流程見 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)。

領域程式對寶石／提醒等只呼叫 `read_catalog_json(CatalogResource::…)`。**Areas + season rewards** 只呼叫 `read_areas_catalog()`。**勿**把 `settings` / `profile` / `build` 模組搬進 Catalog。

### 檔案對照

| 檔案 | 讀取方 | Catalog 鍵 |
|------|--------|------------|
| `data/catalog.db` areas tables | `area_hints.rs` | `read_areas_catalog()`（schema 見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)） |
| `data/flask_reminders.json` | `flask_reminders.rs` | `FlaskReminders`（同上） |
| `data/gem_reminders.json` | `gem_reminders.rs` | `GemReminders`（同上） |
| `data/catalog.db` gems/item_bases/modifiers | `gem_data.rs`、`item_mod_data.rs` | `SkillGems` / `SupportGems` / `ItemBases` / `Modifiers` |
| `data/stage/fetch/` | —（pipeline raw） | — 非 runtime；抓取產物、manifest、events |
| `data/stage/clean/` | —（pipeline cleaned records） | — 非 runtime；清理後資料與 validation summary；清理本身不作 gate |
| `data/stage/catalog.db` | Catalog Dev 可讀寫候選 DB | — 非 runtime；生成的新 `catalog.db`，供對比與人工編輯；不自動 replace `data/catalog.db` |
| `data/stage/diff/` | —（pipeline DB diff） | — 非 runtime；只保存候選 DB vs runtime DB 的 diff report |
| `data/stage/publish/` | —（publish report） | — 非 runtime；發布狀態、發布報告與 replace 記錄 |
| `data/stage/catalog.db.backup` | —（publish backup） | — 非 runtime；發布時由舊 `data/catalog.db` 移動而來 |
| `data/build/*.json` | `build_data.rs`、`area_hints.rs`（覆寫） | — 非 Catalog |
| `data/settings.example.json` | 文件／範例 | — |
| `config/overlay-settings.json` | `settings.rs`（`load_settings` / `save_settings`） | —（gitignore；首次啟動 Rust 從舊 `data/settings.json` 自動 migrate） |
| `config/bd-manager-settings.json` | `settings.rs`（`load_bd_manager_settings` / `save_bd_manager_settings`） | —（gitignore；UI `language`） |
| `config/catalog-dev-settings.json` | `settings.rs`（`load_catalog_dev_settings` / `save_catalog_dev_settings`） | —（gitignore；UI `language`） |
| `data/profile/*.json` | `profiles.rs` | 每角色 `buildFile`（`""` = 不用 BD）；舊 `settings.buildFile` 由 Rust 啟動 migration 移入 active profile 後清除 |

`paths.rs` 解析順序：**exe 同級 `data/`**（portable；與 CWD 無關）→ **相對目前工作目錄** 的 `data`、`../data`、…（`cargo tauri dev` 從 repo 根執行時命中 `./data`）。啟動時若皆未找到，**`eprintln` 提示並 `exit(1)`**，不自動建立空目錄。應用 log 為 **`data/` 父目錄下的 `logs/`**（`overlay.log`、`bd_manager.log`）。

## 应用 log

**SOT**：本節；workflow 验收规则见 [PROJECT_WORKFLOW.md § Diagnostic logging](./PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)。实现 task：[ad-hoc-007](./sprints/Sprint%205/ad-hoc-007-project-logging-module.md)。

### 文件与初始化

| 二进制 | 文件 | Rust 初始化 |
|--------|------|-------------|
| Overlay | `logs/overlay.log` | `app_log::init` / `AppLogKind::Overlay` |
| BD Manager | `logs/bd_manager.log` | `app_log::init_for(BdManager, …)` |
| Catalog Dev | `logs/catalog_dev.log` | `app_log::init_for(CatalogDev, …)` |

- Level 开关：**`POE2OVERLAY_LOG`**（`error` / `warn` / `info` / `debug` / `trace`）。Release 默认 `info`；`dev_mode: true` 时 Overlay 默认 `debug`。
- `ERROR` / `WARN` 同时写 stderr。
- PoE2 **`Client.txt`** 解析与 tail 见 `client_log.rs` / `watcher.rs`；**不**与上述应用 log 混写。

### 统一前端模组

| 路径 | 写入 |
|------|------|
| `src/shared/appLog.ts` | Overlay 与 BD Manager 共用；IPC `trace_app_log` → 各自 binary 的 log 文件 |

DevPanel（`overlayDevLog.ts`）可镜像 compact／walkthrough 调试行；**验收与追溯以文件 log 为准**。

### Level 策略

| Level | 用途 | Release 默认 |
|-------|------|----------------|
| `error` / `warn` | 失败、降级 | 始终保留 |
| `info` | 操作链 milestone | 保留 |
| `debug` | 分支、IPC 摘要 | 需 `POE2OVERLAY_LOG=debug` |
| `trace` | 高频细粒度 | 仅 debug 环境 |

Step 5 Accept 后：删除一次性 trace；临时 `info` 降为 `debug`；**保留** milestone `info`。

### Target 命名（`{binary}-{layer}-{module}`，不双写旧名）

| Target 前缀 | 侧 | 示例 |
|-------------|-----|------|
| `overlay-rust-*` | Overlay Rust | `overlay-rust-app`、`overlay-rust-watcher`、`overlay-rust-window`、`overlay-rust-settings`、`overlay-rust-profiles`、`overlay-rust-hints`、`overlay-rust-build`、`overlay-rust-hotkey`、`overlay-rust-catalog` |
| `overlay-ui-*` | Overlay 前端 | `overlay-ui-app`、`overlay-ui-layout`、`overlay-ui-compact`、`overlay-ui-settings`、`overlay-ui-cards`、`overlay-ui-walkthrough` |
| `bd-rust-*` | BD Manager Rust | `bd-rust-app`、`bd-rust-watcher`、`bd-rust-build`、`bd-rust-catalog` |
| `bd-ui-*` | BD Manager 前端 | `bd-ui-app`、`bd-ui-list`、`bd-ui-editor`、`bd-ui-catalog`、`bd-ui-gear`、`bd-ui-skill`、`bd-ui-dnd`（pointer 拖拽排序：`pointerdown` / `drag.start` / `pointerover.first` / `pointerup`） |
| `catalog-dev-rust-*` | Catalog Dev Rust | `catalog-dev-rust-app`、`catalog-dev-rust-generate`、`catalog-dev-rust-diff`、`catalog-dev-rust-publish`、`catalog-dev-rust-browse` |
| `catalog-dev-ui-*` | Catalog Dev 前端 | `catalog-dev-ui-app`、`catalog-dev-ui-list`、`catalog-dev-ui-pipeline` |
| `shared-rust-*` | 共用 Rust 模組 | `shared-rust-catalog` |

前端调用：`appLog.info("overlay-ui-compact", "minimize.begin", { … })`。

### 验收读 log（agent / 开发者）

```pwsh
Get-Content -Path logs/overlay.log -Tail 120 -Encoding utf8
Get-Content -Path logs/bd_manager.log -Tail 80 -Encoding utf8
Get-Content -Path logs/catalog_dev.log -Tail 80 -Encoding utf8
$env:POE2OVERLAY_LOG='debug'; npm.cmd run tauri -- dev
```

Task doc 须含「验收操作与 log 对照表」；Step 5 agent **自行读取**上列文件对照，无需人类粘贴 log。

**Catalog 讀取逾時**：`read_catalog_json` / `read_areas_catalog` 在背景 thread 執行，逾時 30s（單檔）／45s（areas 合併）；失敗寫 `catalog` / `gem_data` log。前端 `invokeWithTimeout`（`src/api/invokeTimeout.ts`）對 `load_gem_data` 等命令另有逾時，避免 UI 永遠停在 Loading。

**安全**：`paths::build_file` 只接受 basename（防 `../`）；profile 檔名 sanitize。

---

## 開發工作流

### 前置

Node 18+、Rust（Windows MSVC）、PowerShell 7+（`pwsh`）、遊戲內開啟「寫入日誌檔案」。

### 常用命令

```pwsh
cd D:\Project\POE2Overlay
npm.cmd install
npm.cmd run tauri -- dev          # Vite + Overlay + BD Manager + Catalog Dev（scripts/dev/ 編排）
npm.cmd run tauri -- dev --target overlay
npm.cmd run tauri -- dev --target bd-manager
npm.cmd run tauri -- dev --target catalog-dev
npm.cmd run format                # 文字規範 + Rust rustfmt
npm.cmd run check:format          # 編碼／換行 + rustfmt check
npm.cmd run build                 # 僅前端 tsc + vite build（多 HTML 入口）
npm.cmd run check:encoding        # UTF-8 / LF / 無 BOM 檢查
npm.cmd run tauri -- build        # 三 exe（獨立 target）：target-overlay / target-bd-manager / target-catalog-dev

cd src-tauri
cargo clippy -- -D warnings
```

Windows 終端請用 **pwsh**；npm 建議 **`npm.cmd`** 避免 PowerShell shim 問題。

Push 至 GitHub 時，`.github/workflows/ci.yml` 會在 Windows runner 上執行 `check:format`、`build` 與 `cargo clippy`。

### 檢查清單（改碼後）

1. `npm run check:encoding`
2. `npm run build`
3. `cargo clippy -- -D warnings`（有改 Rust 時）
4. 含中文的 JSON／字串勿改編碼（見 ENCODING.md）

Idea、sprint、task 與驗收流程見 **[PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)**；AI prompt 模板見 **[AI_AGENT_PROMPTS.md](./AI_AGENT_PROMPTS.md)**。

---

## 常見修改入口

| 需求 | 主要檔案 |
|------|----------|
| 新日誌欄位／區域解析 | `log_parser.rs`、`watcher.rs` |
| 區域提示邏輯 | `area_hints.rs`、`data/catalog.db`、`data/areasInfo_zh-TW.json` |
| BD 卡片欄位（Overlay **只讀**） | `build_data.rs`、`BUILD_JSON.md`、`src/utils/buildSchema.ts`（載入 migrate、`gearPlansForStage`）、`src/cards/components/*` |
| BD Manager UI（第二 exe） | `bd_manager_main.rs`、`run_bd_manager()`、`src-bd-manager/`、`tauri.bd-manager.conf.json` |
| Catalog Dev UI（第三 exe） | `catalog_dev_main.rs`、`catalog_dev_browse.rs`、`run_catalog_dev()`、pipeline runners、`src-catalog-dev/` |
| BD JSON 寫回 | `build_data.rs`（`save_build_info`）、`bd_catalog.rs`、`src-bd-manager/useBuildEditor.ts` |
| 新 Tauri 命令 | `lib.rs` + `src/api/tauri.ts` + `types.ts` |
| 新 UI 面板 | `CardStack.tsx`、`useCardStack.tsx` |
| 提醒規則 | `reminders/`、`flask_reminders.json` / `gem_reminders.json` |
| 設定項 | `settings.rs`、`SettingsPanel.tsx`、`types.ts` |
| 路徑／打包資料目錄 | `paths.rs`、`README.md` 打包說明 |

---

## 文檔同步

**新增功能、變更行為、或移除對外介面時，程式與文檔須在同一改動內一起更新。** 人類與 AI agent 共用本節；Cursor（`.cursor/rules/docs-sync.mdc`）與 Codex（`AGENTS.md`）會自動提醒。

### 對照表

| 變更內容 | 必查／必更新文檔 |
|----------|------------------|
| Tauri `invoke` 命令（新增、改名、參數、回傳） | `src-tauri/src/lib.rs`、`src/api/tauri.ts`、`src/types.ts`（若需要）、**本文件 IPC Commands 表** |
| Tauri event（新增、改名、payload） | 發送方 Rust、`src/api/tauri.ts` `listen` 封裝、**本文件 IPC Events 表** |
| 玩家可見 UI（卡片、提醒、工具列、快捷鍵） | **USER_GUIDE.md**、必要時本文件「常見修改入口」 |
| 設定面板新欄位 | `settings.rs`、`SettingsPanel.tsx`、`types.ts`、**USER_GUIDE.md**（若玩家需知）、本文件 |
| Catalog DB 結構或語意 | **[CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)**、[CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)、README 短摘要 |
| `data/build/*.json` schema 或程式支援範圍 | **BUILD_JSON.md**、必要時 **CREATE_BUILD.md**（AI 流程）、本文件資料表 |
| 新靜態資料檔（`*_reminders.json`、skills 等） | 本文件資料表、**README.md** 資料檔小節、必要時 USER_GUIDE |
| 新 Rust 模組或前端頂層目錄 | 本文件「目錄地圖」「Rust 模組對照」 |
| 前端狀態／事件訂閱慣例 | 本文件「前端狀態」、必要時 **AGENTS.md** |
| npm / cargo / 腳本工作流 | 本文件「開發工作流」、**README.md**、**PROJECT_WORKFLOW.md**、**AGENTS.md**、必要時 `package.json` |
| task / sprint / commit / 驗收流程 | **PROJECT_WORKFLOW.md**、**AI_AGENT_PROMPTS.md**、**SPRINTS.md**、task docs 或 **sprints/TASK_TEMPLATE.md** |
| AI agent 規則入口維護 | **AI_AGENT_SETUP.md**、**AGENTS.md**、`.cursor/rules/` |
| 編碼或換行政策 | **ENCODING.md**、`.cursor/rules/encoding.mdc` |
| 新增 `docs/*.md` | **docs/README.md** 索引 |
| 多 exe / BD Manager / Catalog Dev 行為 | 本文件「多應用架構」、**SPRINTS I002-\***、I002-01 task doc、I027-01 task doc |

### 原則

1. **ARCHITECTURE.md 是技術單一真相來源**（IPC 表、模組表、資料表）；`AGENTS.md` 與 cursor rules 只做摘要，IPC 變更時先改 ARCHITECTURE。
2. **USER_GUIDE.md 是玩家單一真相來源**（怎麼用、畫面上是什麼）；不要只在 ARCHITECTURE 寫 UI 說明而不更新 USER_GUIDE。
3. **BUILD_JSON.md 是 BD schema 單一真相來源**；**AREAS_JSON.md 是 areas catalog schema 單一真相來源**；程式新支援的欄位必須反映在對應文件與示例。
4. 刪除功能時 **grep 文檔**（命令名、event 名、設定鍵），移除過時段落。
5. 純重構（零 API、零 UI、零資料語意變更）可不更新文檔，但應在 PR／提交說明中註明。

### 文檔改完後

```pwsh
npm.cmd run check:encoding
```

---

## 設計約束（agent 請遵守）

1. **編碼**：UTF-8 無 BOM、LF；`.ps1` 僅 pwsh 7+。見 [ENCODING.md](./ENCODING.md) 與 `.cursor/rules/encoding.mdc`。
2. **IPC**：新後端能力必須同時更新 Rust command、`tauri.ts`、必要時 `types.ts`。
3. **狀態**：避免重複 `listen` 同一 event；靜態資料在 `useOverlayData` 載入後以 props 下傳。
4. **Lock**：背景 thread 用 `sync_util::{mutex_lock,rw_read,rw_write}`，勿對 poison 直接 `expect`。
5. **中文資料**：`data/catalog.db` areas 的繁中顯示名與遊戲日誌位元組一致，禁止 GBK/Big5 轉換。
6. **範圍**：改 bug 時保持最小 diff；不引入未請求的網路／shell 依賴。
7. **文檔同步**：見上一節；feature 與行為變更須同改文檔。

---

## 相關文檔

| 文件 | 讀者 |
|------|------|
| [docs/README.md](./README.md) | **文檔索引**（依角色選入口） |
| [AREAS_JSON.md](./AREAS_JSON.md) | legacy areas.json schema 與顯示語意（schema 1.0 之前） |
| [BUILD_JSON.md](./BUILD_JSON.md) | BD JSON schema 與程式支援範圍 |
| [README.md](../README.md) | 快速入門、areas 最短示例 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 玩家界面說明 |
| [CREATE_BUILD.md](./CREATE_BUILD.md) | AI 自建 BD 流程與 Prompt 模板 |
| [ENCODING.md](./ENCODING.md) | 編碼、換行、工具矩陣 |
| [CATALOG_SQLITE.md](./CATALOG_SQLITE.md) | 可選 SQLite catalog 後端用與驗證 |
| [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md) | `catalog.db` schema |
| [AGENTS.md](../AGENTS.md) | AI agent 入口（Codex / Cursor 摘要） |
