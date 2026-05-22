# Sprint Dashboard

> **文檔目的**：本文件是專案進度入口，讓維護者快速看懂目前 sprint 狀態、已確認 items、可排 task 與歷史 sprint。  
> **不負責**：流程規則以 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) 為準；task doc / summary 格式以 [sprints/README.md](./sprints/README.md) 為準；每個 task 的詳細需求、決策與驗收在 [sprints/](./sprints/)。

> 本文件追蹤已通過 brainstorm review 的 **Above the line** items，並規劃它們是否進入 sprint。  
> 初步 idea、review 理由與 rejected / below the line 決策見 [BRAINSTORM.md](./BRAINSTORM.md)。

## Current Snapshot

| Area | Status |
|------|--------|
| Current Sprint | **[Sprint 4](#current-sprint)** |
| Last completed sprint | [Sprint 3](#sprint-3) — [summary](./sprints/Sprint%203/SUMMARY.md) |
| In-progress tasks | — |
| Active parent items | I002 詳情與編輯（I002-04 / I002-05）；I013 資料驗證（I013-01） |
| Planning rule source | [PROJECT_WORKFLOW.md § Sprint Planning](./PROJECT_WORKFLOW.md#sprint-planning) |
| Task / summary format | [sprints/README.md](./sprints/README.md) |

## Current Sprint

#### Sprint 4

Sprint 4 目標：讓 BD Manager 從「只讀列表」推進到 **結構化詳情編輯**（欄位與 **catalog.db** 聯動），並補齊載入／儲存錯誤 UX；同時建立 **資料驗證命令**，解鎖後續區域與 build 資料擴充。

並行方式：**I002-04** 與 **I013-01** 無硬依賴，可並行。**I002-05** 依賴 I002-04 的 save／詳情路徑，建議 I002-04 核心（save IPC + 詳情頁）就緒後再開或同 sprint 收尾。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I002-04 | BD 詳情與就地編輯 | Planned | [Task doc](./sprints/Sprint%204/I002-04-bd-detail-edit.md)。結構化表單（非 JSON editor）；`extraHints`／gear／skill 與 catalog 聯動；`save_build_info` IPC |
| I013-01 | 資料驗證腳本與命令整合 | Planned | [Task doc](./sprints/Sprint%204/I013-01-data-validation-script.md)。`npm run check:data`；build／areas 引用檢查 |
| I002-05 | BD 載入與儲存錯誤狀態 | Planned | [Task doc](./sprints/Sprint%204/I002-05-bd-error-states.md)。I002-01 build 狀態 taxonomy；依賴 I002-04 |

本 sprint 刻意不包含：I004-*；I011-* / I012-*（多數仍待 I013-01 或 I004-01）；Overlay 新功能；passives 驗證（I004-05）。

## Planning Pool

本區只幫助快速看下一輪可討論內容，**不是 Next Sprint**。正式排程仍需走 Step 3 sprint planning。

### Ready To Consider

| ID | Parent | Task | Why available |
|----|--------|------|---------------|
| I004-01 | I004 | `passives[]` v1 schema 決策 | 無硬依賴，可作為天賦支持 foundation |

### Blocked Or Waiting

| ID | Waiting for |
|----|-------------|
| I004-02 / I004-03 / I004-04 / I004-05 | I004-01（部分另依賴 I013-01） |
| I011-01 / I012-01 | I013-01 |
| I011-02 / I011-03a / I011-03b / I011-04 | I011-01 或後續區域資料前置 |
| I012-02 / I012-03 | I012-01、I013-01 與實際 build task 拆分 |

## Legend

| 欄位 | 值 |
|------|----|
| Item status | `Unscheduled` / `Started` / `Planned` / `In progress` / `Done` / `Deferred` / `Blocked` |
| Priority | `P0` 近期優先或解鎖大量後續；`P1` 核心價值；`P2` 明確有價值但不阻塞主線 |
| Task status | `Unscheduled` / `Planned` / `In progress` / `Done` / `Blocked` |

Parent item 狀態應由其已定義 task 回推：全部 task 都 `Done` 時 item 為 `Done`；部分 foundation / implementation task 完成但仍有未完成 task 時為 `Started`；尚未排 task 時維持 `Unscheduled`。

## Above The Line Items

本區記錄拆分前的 parent-level item；具體可排 sprint 的工作在 [Task List](#task-list) 追蹤。

| ID | Name | Description | Status | Priority |
|----|------|-------------|--------|----------|
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；編輯時可查看區域 catalog 輔助填 `extraHints`；Overlay 對 build 只讀。 | Started | P0 |
| I013 | 資料驗證 | 用腳本檢查 build schema、區域名、文案長度、天賦段落等資料問題。 | Started | P0 |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦；第一版只做文字步驟、關鍵節點或等級段，不做完整互動天賦樹。 | Unscheduled | P1 |
| I011 | 區域資料 | Long-running item：逐步補全 `areas.json`，包含 ACT 後續、終局、Boss／關鍵戰機制一句提示、城鎮與野外 hint；每批資料需可獨立驗收。 | Unscheduled | P1 |
| I012 | 更多 BD | Long-running item：在 `data/build/` 持續增加更多可選 build JSON；每份 build 單獨追蹤、驗證與驗收。 | Unscheduled | P1 |
| I026 | 首次啟動引導 | 第一次啟動的分步引導：開遊戲寫入日誌、偵測或填 `Client.txt`、可選 BD、透明度與浮球說明等。 | Done | P1 |
| I001 | Client.txt 連線健康狀態 | 首次啟動與日常使用時，用主畫面紅／黃／綠狀態點讓使用者一眼知道 `Client.txt` 是否正常；有問題時點擊進設定頁，只顯示未設定、路徑無效或需重啟／重新儲存等可行動原因，技術性的 watcher 狀態留給 log / Dev。 | Done | P0 |
| I008 | Profile Build | 每個 profile 綁定自己的 `buildFile`，換角或手動切 profile 時自動載入對應 build 並重載 area hints。 | Done | P0 |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Done | P2 |
| I009 | 浮球 Hint | Overlay 最小化為浮球時，每次換區短暫彈出 hint、BD extraHints 與本區 rewards，並可設定開關與顯示時長。 | Done | P2 |

## Task List

本區追蹤拆分後的具體 task。`parentId` 對應上方 Above The Line item ID；sprint 只安排 Task List 中的 task。

| ID | parentId | Name | Sprint | Status | Dependencies | Notes |
|----|----------|------|--------|--------|--------------|-------|
| I002-01 | I002 | BD 管理資訊架構 | Sprint 1 | Done | 無 | Task doc: [I002-01 BD management IA](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I002-02 | I002 | BD Manager 雙 binary 與 dev 同啟 | Sprint 2 | Done | I002-01 | Task doc: [I002-02 BD Manager dual binary and dev startup](./sprints/Sprint%202/I002-02-bd-manager-dual-binary-dev.md)。第二 exe（如 `poe2-bd-manager`）、一般視窗配置、Vite 入口；`npm run tauri -- dev` 同時啟動 overlay + manager |
| I002-03 | I002 | BD 列表界面 | Sprint 3 | Done | I002-02 | Task doc: [I002-03 BD list view](./sprints/Sprint%203/I002-03-bd-list-view.md)。瀏覽所有 build 縮略；不含 active build 選擇 |
| I002-04 | I002 | BD 詳情與就地編輯 | Sprint 4 | Planned | I002-03 | Task doc: [I002-04 BD detail and structured edit](./sprints/Sprint%204/I002-04-bd-detail-edit.md)。結構化表單；catalog 聯動；`save_build_info` IPC |
| I002-05 | I002 | BD 載入與儲存錯誤狀態 | Sprint 4 | Planned | I002-04 | Task doc: [I002-05 BD load and save error states](./sprints/Sprint%204/I002-05-bd-error-states.md)。I002-01 build 狀態 taxonomy |
| I013-01 | I013 | 資料驗證腳本與命令整合 | Sprint 4 | Planned | 無 | Task doc: [I013-01 Data validation script](./sprints/Sprint%204/I013-01-data-validation-script.md)。`check:data`；build／areas 引用檢查 |
| I004-01 | I004 | `passives[]` v1 schema 決策 | Unscheduled | Unscheduled | 無 | 定義第一版語意並同步 `BUILD_JSON.md`，必要時同步 `CREATE_BUILD.md` |
| I004-02 | I004 | Passives 型別與 build parsing | Unscheduled | Unscheduled | I004-01 | 更新 Rust / TS 型別與讀取路徑，保持與 build JSON schema 對齊 |
| I004-03 | I004 | Passives 卡片渲染 | Unscheduled | Unscheduled | I004-02 | 在現有 Passives 卡顯示文字步驟、關鍵節點或等級段 |
| I004-04 | I004 | Passives 範例資料 | Unscheduled | Unscheduled | I004-01 | 補至少一份 build 的 `passives[]` 示例，供 UI 與驗證使用；範例資料可先補，但完整驗收需等 I004-03 能渲染後完成 |
| I004-05 | I004 | Passives 驗證規則 | Unscheduled | Unscheduled | I004-01, I013-01 | 在資料驗證腳本中加入天賦段落檢查。 |
| I011-01 | I011 | 區域資料補全範圍切分 | Unscheduled | Unscheduled | I013-01 | 決定按 Act、終局或資料類型分批；定義抽樣驗證方式 |
| I011-02 | I011 | ACT 後續區域補全 | Unscheduled | Unscheduled | I011-01 | 補 `areas.json` ACT 後續區域、城鎮與野外 hint |
| I011-03a | I011 | ACT Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-02 | 為 ACT 重要 Boss 或關鍵戰加入一句提示，不另開新模組 |
| I011-03b | I011 | 終局 Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-04 | 為終局重要 Boss 或關鍵戰加入一句提示；可視資料量再拆更小批次 |
| I011-04 | I011 | 終局區域資料補全 | Unscheduled | Unscheduled | I011-01 | 補終局相關區域與提示；可視資料量再拆更小批次 |
| I012-01 | I012 | Build 候選清單與優先順序 | Unscheduled | Unscheduled | I013-01 | 決定要新增哪些 build archetype、語言、來源與最低內容標準 |
| I012-02 | I012 | 新增單份 build JSON | Unscheduled | Unscheduled | I012-01, I013-01 | 模板列；新增 build 時複製為 I012-02a、I012-02b 等並改名稱，每份 build 單獨追蹤且需通過 schema 與文案檢查 |
| I012-03 | I012 | Build 生成流程回饋 | Unscheduled | Unscheduled | I012-02 | 將新增 build 過程中發現的 schema / prompt 問題回寫 `BUILD_JSON.md` 或 `CREATE_BUILD.md`；排 sprint 時依賴實際複製出的 I012-02a / I012-02b 等 build task。 |
| I026-01 | I026 | 首次啟動引導 | Sprint 3 | Done | I001-03, I008-02 | Task doc: [I026-01 Onboarding wizard](./sprints/Sprint%203/I026-01-onboarding-wizard.md)。首次 walkthrough、13 步旁注、設定重播、× 退出／─ 浮球；Step 6 移除 Dev 每次 walkthrough 殘留。 |
| I001-01 | I001 | Watcher 狀態與錯誤 taxonomy | Sprint 1 | Done | 無 | Task doc: [I001-01 Watcher status taxonomy](./sprints/Sprint%201/I001-01-watcher-status-taxonomy.md) |
| I001-02 | I001 | 設定頁監聽狀態顯示 | Sprint 1 | Done | I001-01 | Task doc: [I001-02 Settings watcher status](./sprints/Sprint%201/I001-02-settings-watcher-status.md)。已完成第一版；依最新產品方向重新評估後，不 rollback，但後續需簡化 UI 與文案。 |
| I001-03 | I001 | Client.txt 健康狀態指示器與診斷簡化 | Sprint 2 | Done | I001-01, I001-02 | Task doc: [I001-03 Client.txt health indicator](./sprints/Sprint%202/I001-03-client-txt-health-indicator.md)。單一後續 task：Overlay header 左上角紅／黃／綠 indicator；紅色點擊開啟設定頁診斷；設定頁正常狀態極簡、有問題時只顯示可行動原因；最近事件降噪；同步 `USER_GUIDE.md` 與必要的 `ARCHITECTURE.md`。 |
| I008-01 | I008 | Profile build 遷移語意 | Sprint 1 | Done | 無 | Task doc: [I008-01 Profile build migration semantics](./sprints/Sprint%201/I008-01-profile-build-migration-semantics.md) |
| I008-02 | I008 | Profile build schema、切換與設定 UI | Sprint 2 | Done | I008-01 | Task doc: [I008-02 Profile build schema switching settings UI](./sprints/Sprint%202/I008-02-profile-build-schema-switching-settings-ui.md)。單一後續 task：擴 profile `buildFile` schema、Rust/TS 型別與 IPC payload；舊 `settings.buildFile` migration；換角或手動切 profile 時載入對應 build 並 reload area hints；設定頁 Profile 區作為唯一選 BD 入口；同步 `USER_GUIDE.md`、`ARCHITECTURE.md` 與 migration note。 |
| I010-01 | I010 | Overlay 熱鍵 | Sprint 2 | Done | 無 | Task doc: [I010-01 Overlay hotkey](./sprints/Sprint%202/I010-01-overlay-hotkey.md)。單一 task：在實作前先於 task doc 決定 window-focused 或 global shortcut；實作快速顯示、隱藏或恢復 overlay；若採 global shortcut，包含 Tauri capability / Rust 註冊 / 設定項；同步 `USER_GUIDE.md` 與必要的 `ARCHITECTURE.md`。 |
| I009-01 | I009 | 浮球換區 hint | Sprint 3 | Done | 無 | Task doc: [I009-01 Compact area hint](./sprints/Sprint%203/I009-01-compact-area-hint.md)。浮球換區短暫 hint、設定 enabled/duration、BD extraHints、Alt 互動、compact session 重啟持久化。 |
| ad-hoc-001 | — | 裝備卡槽展開狀態持久化 | Sprint 3 | Done | 無 | Task doc: [ad-hoc-001](./sprints/Sprint%203/ad-hoc-001-gear-slot-visibility-persist.md)。localStorage 按 profile 名分桶。 |
| ad-hoc-002 | — | 裝備詞條 `/` 邊界換行 | Sprint 3 | Done | 無 | Task doc: [ad-hoc-002](./sprints/Sprint%203/ad-hoc-002-gear-affix-line-wrap.md)。詞綴只在 `/` 分隔處換行。 |
| ad-hoc-003 | — | 浮球換區提示含區域獎勵 | Sprint 3 | Done | 無 | Task doc: [ad-hoc-003](./sprints/Sprint%203/ad-hoc-003-compact-toast-rewards.md)。浮球 toast 含 rewards，對齊 overlay 區域卡。 |

## Sprint History

本區只保留已收尾 sprint。**不使用 `Next Sprint`**；Step 3 sprint planning 確認後，新 plan 直接寫入上方 [Current Sprint](#current-sprint)。

從 [Task List](#task-list) 挑選可並行、可完成的一組 task 排入 sprint；sprint 區塊與 summary 模板見 [sprints/README.md](./sprints/README.md)。若排新 sprint 時 Current 仍有未完成 task，須先 Step 6 收尾、延後移出，或明確寫入「刻意不包含」與後續狀態，不可靜默覆蓋。

#### Sprint 3

Sprint 3 目標：完成首次啟動與最小化使用體驗，讓新玩家更容易開始使用，也讓浮球模式能在換區時提供提示；同時把 BD Manager 從 shell 推進到可瀏覽 build 的列表界面。

並行方式：I026-01、I009-01、I002-03 沒有互相硬依賴，可並行。Sprint 3 **ad-hoc**（ad-hoc-001～003）為 Overlay 體驗熱修，與 I002-03 無硬依賴，可並行。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I002-03 | BD 列表界面 | Done | [Task doc](./sprints/Sprint%203/I002-03-bd-list-view.md) |
| I026-01 | 首次啟動引導 | Done | [Task doc](./sprints/Sprint%203/I026-01-onboarding-wizard.md) |
| I009-01 | 浮球換區 hint | Done | [Task doc](./sprints/Sprint%203/I009-01-compact-area-hint.md) |
| ad-hoc-001 | 裝備卡槽展開狀態持久化 | Done | [Task doc](./sprints/Sprint%203/ad-hoc-001-gear-slot-visibility-persist.md) |
| ad-hoc-002 | 裝備詞條 `/` 邊界換行 | Done | [Task doc](./sprints/Sprint%203/ad-hoc-002-gear-affix-line-wrap.md) |
| ad-hoc-003 | 浮球換區提示含區域獎勵 | Done | [Task doc](./sprints/Sprint%203/ad-hoc-003-compact-toast-rewards.md) |

本 sprint 刻意不包含：I002-04 / I002-05；I013-01；I004-*；I011-* / I012-*。

驗收報告：[Sprint 3 SUMMARY.md](./sprints/Sprint%203/SUMMARY.md)

#### Sprint 2

Sprint 2 目標：收斂 Sprint 1 已開始的 foundation——讓 Overlay 的 profile/build ownership 真正落地，讓 Client.txt 健康狀態回到主畫面可見，同時建立 PoE2 BD Manager 第二 exe 基礎。

並行方式：I002-02、I008-02、I001-03、I010-01 可並行；I002-02 與 I008-02 的硬依賴已在 Sprint 1 完成。I010-01 無硬依賴。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I002-02 | BD Manager 雙 binary 與 dev 同啟 | Done | [Task doc](./sprints/Sprint%202/I002-02-bd-manager-dual-binary-dev.md) |
| I008-02 | Profile build schema、切換與設定 UI | Done | [Task doc](./sprints/Sprint%202/I008-02-profile-build-schema-switching-settings-ui.md) |
| I001-03 | Client.txt 健康狀態指示器與診斷簡化 | Done | [Task doc](./sprints/Sprint%202/I001-03-client-txt-health-indicator.md) |
| I010-01 | Overlay 熱鍵 | Done | [Task doc](./sprints/Sprint%202/I010-01-overlay-hotkey.md) |

本 sprint 刻意不包含：I002-03～I002-05（等 I002-02）、I013-01、I004/I011/I012 多數資料驗證依賴項、I026-01（依賴 I001-03 與 I008-02）、I009-01。

驗收報告：[Sprint 2 SUMMARY.md](./sprints/Sprint%202/SUMMARY.md)

#### Sprint 1

Sprint 1 目標：優先推進 I001 監聽狀態與 I002 BD 管理的 foundation。交付監聽狀態 taxonomy／UI 規劃，並定案 **獨立 BD Manager exe** IA 與 Profile build ownership，避免後續雙 app 返工。

並行方式：I001-01 是 I001-02 的前置；I002-01 與 I008-01 可並行，定案 BD Manager 不負責 profile 綁 BD、Overlay 對 build 只讀。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I001-01 | Watcher 狀態與錯誤 taxonomy | Done | [Task doc](./sprints/Sprint%201/I001-01-watcher-status-taxonomy.md) |
| I001-02 | 設定頁監聽狀態顯示 | Done | [Task doc](./sprints/Sprint%201/I001-02-settings-watcher-status.md) |
| I002-01 | BD 管理資訊架構 | Done | [Task doc](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I008-01 | Profile build 遷移語意 | Done | [Task doc](./sprints/Sprint%201/I008-01-profile-build-migration-semantics.md) |

驗收報告：[Sprint 1 SUMMARY.md](./sprints/Sprint%201/SUMMARY.md)

#### Sprint 0

| Sprint | Items | Outcome |
|--------|-------|---------|
| - | - | - |
