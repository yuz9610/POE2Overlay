# Sprint Dashboard

> **文檔目的**：本文件是專案進度入口，讓維護者快速看懂目前 sprint 狀態、已確認 items、可排 task 與歷史 sprint。  
> **不負責**：流程規則以 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) 為準；task doc / summary 格式以 [sprints/README.md](./sprints/README.md) 為準；每個 task 的詳細需求、決策與驗收在 [sprints/](./sprints/)。

> 本文件追蹤已通過 brainstorm review 的 **Above the line** items，並規劃它們是否進入 sprint。  
> 初步 idea、review 理由與 rejected / below the line 決策見 [BRAINSTORM.md](./BRAINSTORM.md)。

## 格式速查

| 需要 | 參考 |
|------|------|
| Sprint 區塊格式（目標、並行方式、進度表、刻意不包含） | [sprints/README.md § Sprint 區塊格式](./sprints/README.md#sprint-區塊格式sprintsmd) |
| Task doc 章節（Metadata → 需求 → Scope → 驗證方式 → …） | [sprints/README.md § Task doc 章節](./sprints/README.md#task-doc-章節) |
| SUMMARY.md 模板 | [sprints/README.md § SUMMARY.md 模板](./sprints/README.md#summarymd-模板-step-6) |
| Task / sprint 狀態轉移規則 | [PROJECT_WORKFLOW.md § 狀態轉移](./PROJECT_WORKFLOW.md#狀態轉移) |
| Dependency 欄只放硬依賴 task ID 或 `無` | [PROJECT_WORKFLOW.md § Sprint Planning](./PROJECT_WORKFLOW.md#sprint-planning) |
| Step 4 不 commit；Step 5 Accept 後才 commit | [PROJECT_WORKFLOW.md § Commit Message](./PROJECT_WORKFLOW.md#commit-message) |

## Current Snapshot

| Area | Status |
|------|--------|
| Current Sprint | [Sprint 9](#sprint-9) |
| Last completed sprint | [Sprint 8](#sprint-8) — [summary](./sprints/Sprint%208/SUMMARY.md) |
| In-progress tasks | — |
| Deferred / waiting | ad-hoc-005、ad-hoc-015、I030-05、I032-03 |
| Active parent items | I027（Started）、I032（Started） |
| Planning rule source | [PROJECT_WORKFLOW.md § Sprint Planning](./PROJECT_WORKFLOW.md#sprint-planning) |
| Task / summary format | [sprints/README.md](./sprints/README.md) |

## Current Sprint

#### Sprint 9

Sprint 9 目標：把 Sprint 8 ad-hoc-013 拆出的剩餘問題收斂成可驗收 task：飾品 item bases 流水線、BD Manager 顯示 polish、draft-1 import / conversion（I032-04），以及 draft prompt / conversion / Issue navigator 對齊（ad-hoc-016）。

並行方式：ad-hoc-014 是資料流水線；ad-hoc-015 可先處理顯示 polish；I032-04 與 ad-hoc-016（依 I032-04）可與 ad-hoc-014 並行。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| ad-hoc-014 | 飾品 item bases 抓取、清洗、生成 DB | Done | **Accept 2026-05-26**。補 rings / belts / amulets item-bases fetch、clean、candidate DB generation；新增 category blacklist；驗證 `catalog_localized_text` 三語。Task doc: [ad-hoc-014](./sprints/Sprint%209/ad-hoc-014-accessory-item-bases-catalog.md) |
| ad-hoc-015 | BD Manager 顯示優化 | Deferred | **Deferred 2026-05-27**。延後處理三語顯示 polish、missing i18n key、raw slug fallback、slot / affix / empty-state 顯示掃描。Task doc: [ad-hoc-015](./sprints/Sprint%209/ad-hoc-015-bd-manager-display-polish.md) |
| I032-04 | draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion | Done | **Accept 2026-05-26**。Import draft-1 後可用 catalog 生成 1.0 candidate，標記無法自動處理項，允許手動修改並保存為 1.0 schema；follow-up 支援詞綴模板、chip 排序、source-priority dedup、attribute tag 與 `upgradeByAffix`。Task doc: [I032-04](./sprints/Sprint%209/I032-04-draft-import-catalog-conversion.md) |
| ad-hoc-017 | BD Manager 標籤切換保留詞綴 | Done | **Conditional Accept 2026-05-27**。切換 category 標籤時保留已選擇的 affix chip；新標籤不支援時改為「需要修改」樣式而非刪除。驗收補充：log 對照表與既有 i18n warning 清理轉交 ad-hoc-015。Task doc: [ad-hoc-017](./sprints/Sprint%209/ad-hoc-017-bd-manager-affix-retain-on-tag-switch.md) |
| ad-hoc-016 | draft-1 prompt 優化 + conversion 強化 + UI 問題引導 | Done | **P1–P5 完成 2026-05-27**；**Accept 2026-05-27**（本地 UI 驗收）。draft schema + 三語 prompt（`promptVersion` 仍 `"1"`）+ conversion（category/source/upgrade/template）；Issue Summary + inline 標記 + template 確認。Task doc: [ad-hoc-016](./sprints/Sprint%209/ad-hoc-016-draft-prompt-optimization-conversion-ui.md) |
| ad-hoc-018 | draft prompt 優化 + draft JSON schema 調整（Sprint 9 延伸） | Done | **Accept 2026-05-27**。三語 prompt／draft schema 收斂；`prepare_draft_document`；legacy 欄位剝離。Task doc: [ad-hoc-018](./sprints/Sprint%209/ad-hoc-018-draft-prompt-schema-refine.md) |
| ad-hoc-019 | BD Manager transition UI + DnD + Mobalytics shorthand | Done | **Accept 2026-05-27**。階段 transition 面板與 bucket 排序；pointer 詞綴／transition 拖拽；`affix_shorthand` conversion；`bd-ui-dnd` log。Task doc: [ad-hoc-019](./sprints/Sprint%209/ad-hoc-019-bd-manager-transition-dnd-shorthand.md) |
| ad-hoc-020 | Overlay Build JSON 1.0 runtime 對齊（persisted transition） | Done | **Accept 2026-05-27**。Transition 卡以 JSON `stages[].transition` 為唯一來源；裝備卡詞綴／upgradeByAffix 本地化 + P/S tier。Task doc: [ad-hoc-020](./sprints/Sprint%209/ad-hoc-020-overlay-build-json-1-0.md) |

本 sprint 刻意不包含：I004-01 / I031-01（仍可排但本輪先處理 ad-hoc-013 handoff）；I030-05（維持 Deferred）；I032-03 舊發布 gate（由 I032-04 先處理 draft import / conversion）；e2e test infra；I027-02；I011 / I012 大批量資料擴充；ad-hoc-005（Deferred）。

## Planning Pool

本區只幫助快速看下一輪可討論內容，**不是 Next Sprint**。正式排程仍需走 Step 3 sprint planning。

### Ready To Consider

| ID | Parent | Task | Why available |
|----|--------|------|---------------|
| I004-01 | I004 | `passives[]` v1 schema 決策 | 無硬依賴，可作為天賦支持 foundation |
| I031-01 | I031 | Act／地圖計時語意與儲存 schema | BRAINSTORM 已定案；可排 task doc |

### Blocked Or Waiting

| ID | Waiting for |
|----|-------------|
| ad-hoc-005 | 玩家 feedback：F6 桌面／遊戲前台是否有效、換鍵是否有效、Alt 互動、管理員／環境；見 [task doc 問卷](./sprints/Sprint%205/ad-hoc-005-alt-click-foreground.md#feedback-問卷待收集) |
| I004-02 / I004-03 / I004-04 / I004-05 | I004-01 |
| I027-02 | I027-03（建議瀏覽穩定後再排） |
| I030-05 | Deferred：catalog 顯示由 I030-04 覆蓋；Build JSON 1.0 runtime 由 I030-09（Sprint 8）；polish 並入 ad-hoc-013 sweep |
| I011-02 / I011-03a / I011-03b / I011-04 | I011-01 或後續區域資料前置 |
| I012-02 / I012-03 | I012-01；I012-02 另建議 I032-03 或 `check:build-schema` 就緒 |
| I031-02 / I031-03 | I031-01 |

## Legend

| 欄位 | 值 |
|------|----|
| Item status | `Unscheduled` / `Started` / `Planned` / `In progress` / `Done` / `Deferred` / `Blocked` |
| Priority | `P0` 近期優先或解鎖大量後續；`P1` 核心價值；`P2` 明確有價值但不阻塞主線 |
| Task status | `Unscheduled` / `Planned` / `In progress` / `Done` / `Blocked` / `Deferred` |

Parent item 狀態應由其已定義 task 回推：全部 task 都 `Done` 時 item 為 `Done`；部分 foundation / implementation task 完成但仍有未完成 task 時為 `Started`；尚未排 task 時維持 `Unscheduled`。

## Above The Line Items

本區記錄拆分前的 parent-level item；具體可排 sprint 的工作在 [Task List](#task-list) 追蹤。

| ID | Name | Description | Status | Priority |
|----|------|-------------|--------|----------|
| I027 | Catalog 開發維護 UI | 第三 exe **`poe2-catalog-dev`**：瀏覽／編輯 **`catalog.db`**；dev `--target` 可單啟 overlay／bd-manager／catalog-dev 或全部；release build 統一打包三個 exe。 | Started | P0 |
| I032 | AI build 入庫工作流 | 外部 AI + prompt 產 draft JSON → BD Manager 檢視／編輯 → 發布至 `data/build/`；草稿 `data/build/.drafts/`。 | Started | P1 |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦；第一版只做文字步驟、關鍵節點或等級段，不做完整互動天賦樹。 | Unscheduled | P1 |
| I031 | Act／地圖通關計時 | 每張 map 累計停留；Act1 完成 = 首次進 Act2 map；重訪 town 累計時間。 | Unscheduled | P2 |
| I011 | 區域資料 | Long-running item：逐步補全 areas catalog（DB），包含 ACT 後續、終局、Boss／關鍵戰機制一句提示、城鎮與野外 hint；每批資料需可獨立驗收。 | Unscheduled | P1 |
| I012 | 更多 BD | Long-running item：在 `data/build/` 持續增加更多可選 build JSON；每份 build 單獨追蹤、驗證與驗收。 | Unscheduled | P1 |
| I013 | 資料驗證 | 原全 `data/` 驗證；**catalog 範圍已併入 I029**；I013-01 維持 Deferred 不 reopen。 | Deferred | P0 |
| I029 | poe2db Catalog 更新流水線 | 抓取 poe2db → 清理 → 生成候選 `catalog.db`（不 replace）→ DB 對比 → Catalog Dev 編輯 → 發布（備份後 replace `data/catalog.db`）；所有產物歸於 `data/stage/`。**承接原 I013 catalog 驗證 scope**。 | Done | P0 |
| I030 | 全鏈路多語言 | UI、build、catalog、areas 多語言；執行期 locale 與 Client.txt 遊戲語言一致。Sprint 8 完成核心 scope；I030-05 polish 維持 Deferred。 | Done | P1 |
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；編輯時可查看區域 catalog 輔助填 `extraHints`；Overlay 對 build 只讀。 | Done | P0 |
| I026 | 首次啟動引導 | 第一次啟動的分步引導：開遊戲寫入日誌、偵測或填 `Client.txt`、可選 BD、透明度與浮球說明等。 | Done | P1 |
| I001 | Client.txt 連線健康狀態 | 首次啟動與日常使用時，用主畫面紅／黃／綠狀態點讓使用者一眼知道 `Client.txt` 是否正常；有問題時點擊進設定頁，只顯示未設定、路徑無效或需重啟／重新儲存等可行動原因，技術性的 watcher 狀態留給 log / Dev。 | Done | P0 |
| I008 | Profile Build | 每個 profile 綁定自己的 `buildFile`，換角或手動切 profile 時自動載入對應 build 並重載 area hints。 | Done | P0 |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Done | P2 |
| I009 | 浮球 Hint | Overlay 最小化為浮球時，每次換區短暫彈出 hint、BD extraHints 與本區 rewards，並可設定開關與顯示時長。 | Done | P2 |

## Task List

本區追蹤拆分後的具體 task。`parentId` 對應上方 Above The Line item ID；sprint 只安排 Task List 中的 task。

| ID | parentId | Name | Sprint | Status | Dependencies | Notes |
|----|----------|------|--------|--------|--------------|-------|
| I027-01 | I027 | Catalog Dev 第三 exe 與 dev `--target` | Sprint 6 | Done | 無 | 新增 `poe2-catalog-dev` binary（v1 唯讀瀏覽 `catalog.db`）；`npm run tauri -- dev --target overlay\|bd-manager\|catalog-dev\|all`（預設 `all` = Vite + 所選 exe）；release / portable 統一打包三個 exe。**Accept 2026-05-23**。Task doc: [I027-01](./sprints/Sprint%206/I027-01-catalog-dev-exe.md) |
| I027-03 | I027 | Catalog Dev 全 domain 瀏覽（新 schema） | Sprint 7 | Done | I029-04, I030-02, ad-hoc-010 | Catalog Dev 瀏覽 areas/skills/item-bases/modifiers；breaking 停 legacy 瀏覽。**Conditional Accept 2026-05-24**。Task doc: [I027-03](./sprints/Sprint%207/I027-03-catalog-dev-full-domain-browse.md) |
| I027-04 | I027 | Catalog Dev 資料流程優化 | Sprint 7 | Done | I027-03, I029-01, I029-02, I029-03, I029-04 | Catalog Dev 流程改為抓取 → 清理 → 生成候選 `catalog.db` → DB 對比 → 編輯 → 發布；candidate DB 為 `data/stage/catalog.db`，發布才備份並 replace runtime DB。**Accept 2026-05-25**。Task doc: [I027-04](./sprints/Sprint%207/I027-04-catalog-dev-pipeline-workflow.md) |
| I027-02 | I027 | Catalog Dev DB 編輯 | Unscheduled | Unscheduled | I027-03 | 在第三 exe 內寫入 `catalog.db`；不寫 JSON staging |
| I030-01 | I030 | 全鏈路 locale 架構 | Sprint 7 | Done | 無 | 定義 locale source、fallback、Client.txt 多語 alias identity、資料讀寫責任與 Overlay / BD Manager / Catalog Dev 契約。**Accept 2026-05-24**。Task doc: [I030-01](./sprints/Sprint%207/I030-01-locale-architecture.md) |
| I030-02 | I030 | Catalog 多語 schema | Sprint 7 | Done | I030-01 | 定義 areas / sections / maps / towns / rewards / hints / Client.txt aliases，以及 skills / bases / modifiers 等 catalog domain 多語 schema。**Accept 2026-05-24**。Task doc: [I030-02](./sprints/Sprint%207/I030-02-multilingual-data-schema.md) |
| I030-04 | I030 | 三 app 多語讀取與顯示 | Sprint 7 | Done | I030-02 | **Accept 2026-05-25**。Catalog locale 讀取與顯示（Overlay / BD Manager / Catalog Dev）+ Settings UI locale 下拉 + locale 切換 reload；不含 Build JSON 1.0 runtime / migration（→ I030-09）。Task doc: [I030-04](./sprints/Sprint%207/I030-04-app-locale-display.md) |
| I030-07 | I030 | Build JSON 多語 schema | Sprint 7 | Done | I030-01 | Schema 1.0（`gemRefs`、`baseRefs`、`areaRef`、`mainSkillRefs`）；v2 Legacy；draft-1 獨立類別；migration contract 交 I030-09 實作。**Accept 2026-05-25**。Task doc: [I030-07](./sprints/Sprint%207/I030-07-build-json-locale-schema.md) |
| I030-05 | I030 | Build 顯示多語 | Deferred | Deferred | I030-04, I030-09 | Sprint 7 不建立 task doc；catalog 顯示由 I030-04 處理、Build JSON 1.0 runtime 由 I030-09 處理，後續如需 polish 再 review。 |
| I030-08 | I030 | UI chrome i18n（三 app 三 locale baseline，每 binary 獨立 locale） | Sprint 8 | Done | I030-01 | 為 app 固定 UI 文案建立 i18n framework / resource 結構；不承載 catalog/build domain data，本地化資料仍由 shared locale resolver 處理；**每 binary 獨立 UI locale dropdown** + 獨立 `config/<binary>-settings.json`，不與 I030-04 catalog locale 共用；舊 `data/settings.json` 啟動時自動遷移到 `config/overlay-settings.json`。Task doc: [I030-08](./sprints/Sprint%208/I030-08-ui-chrome-i18n.md) |
| I030-09 | I030 | Build JSON 1.0 runtime + migration | Sprint 8 | Done | I030-07 | **Accept 2026-05-26**。Rust `BuildInfo` / TS Build 型別 1.0-only（`gemRefs` / `baseRefs` / `areaRef` / `mainSkillRefs`）；`extraHints[].areaRef` 透過 catalog `stable_id` 解析；catalog lookup 失敗時 UI 顯示原始 ref + `appLog.warn` / `logs/overlay.log` 警告；內建 3 份 build（2 leveling guide + onboarding sample）一次性離線 migrate 至 1.0；BD Manager 不再支援 v2。Task doc: [I030-09](./sprints/Sprint%208/I030-09-build-json-1-0-runtime.md) |
| I032-01 | I032 | AI build prompt pack | Sprint 5 | Done | 無 | draft-1 + 三語 prompt + `check:build-draft-schema`。**Accept 2026-05-23**。Task doc: [I032-01](./sprints/Sprint%205/I032-01-ai-build-prompt-pack.md) |
| I032-02 | I032 | Draft 檢視與編輯（`.drafts/`） | Sprint 5 | Done | I032-01 | BD Manager **Import** + Draft 列表／編輯。**Accept 2026-05-23**。Task doc: [I032-02](./sprints/Sprint%205/I032-02-draft-view-edit.md) |
| I032-03 | I032 | 發布 gate（draft → published） | Sprint 5 | Deferred | I032-02, I030 | draft→v3 發布；Sprint 5 不交付。Task doc: [I032-03](./sprints/Sprint%205/I032-03-publish-gate.md) |
| I032-04 | I032 | draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion | Sprint 9 | Done | I032-01, I032-02, I030-09 | **Accept 2026-05-26**。Import draft-1 後可用 catalog 生成 Build JSON 1.0 candidate，標記無法自動處理項，可手動修正後保存為 1.0 schema；follow-up 支援詞綴模板、chip 排序、source-priority dedup、attribute tag 與 `upgradeByAffix`。Task doc: [I032-04](./sprints/Sprint%209/I032-04-draft-import-catalog-conversion.md) |
| I004-01 | I004 | `passives[]` v1 schema 決策 | Unscheduled | Unscheduled | 無 | 定義第一版語意並同步 `BUILD_JSON.md`，必要時同步 `CREATE_BUILD.md` |
| I004-02 | I004 | Passives 型別與 build parsing | Unscheduled | Unscheduled | I004-01 | 更新 Rust / TS 型別與讀取路徑，保持與 build JSON schema 對齊 |
| I004-03 | I004 | Passives 卡片渲染 | Unscheduled | Unscheduled | I004-02 | 在現有 Passives 卡顯示文字步驟、關鍵節點或等級段 |
| I004-04 | I004 | Passives 範例資料 | Unscheduled | Unscheduled | I004-01 | 補至少一份 build 的 `passives[]` 示例，供 UI 與驗證使用；範例資料可先補，但完整驗收需等 I004-03 能渲染後完成 |
| I004-05 | I004 | Passives 驗證規則 | Unscheduled | Unscheduled | I004-01 | 擴展 `check:build-schema` 或同級腳本檢查天賦段落 |
| I031-01 | I031 | 計時語意與儲存 schema | Unscheduled | Unscheduled | 無 | Task doc：BRAINSTORM I031 定案；Act 完成／map 累計／profile session |
| I031-02 | I031 | 計時後端（watcher + 持久化） | Unscheduled | Unscheduled | I031-01 | `Client.txt` 換區 + areas section |
| I031-03 | I031 | 計時 UI | Unscheduled | Unscheduled | I031-02 | 設定頁或專區顯示 Act／map 累計 |
| I011-01 | I011 | 區域資料補全範圍切分 | Unscheduled | Unscheduled | 無 | 決定按 Act、終局或資料類型分批；catalog 驗收看 I029-02 |
| I011-02 | I011 | ACT 後續區域補全 | Unscheduled | Unscheduled | I011-01 | 補 `areas.json` ACT 後續區域、城鎮與野外 hint |
| I011-03a | I011 | ACT Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-02 | 為 ACT 重要 Boss 或關鍵戰加入一句提示，不另開新模組 |
| I011-03b | I011 | 終局 Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-04 | 為終局重要 Boss 或關鍵戰加入一句提示；可視資料量再拆更小批次 |
| I011-04 | I011 | 終局區域資料補全 | Unscheduled | Unscheduled | I011-01 | 補終局相關區域與提示；可視資料量再拆更小批次 |
| I012-01 | I012 | Build 候選清單與優先順序 | Unscheduled | Unscheduled | 無 | 決定要新增哪些 build archetype、語言、來源與最低內容標準 |
| I012-02 | I012 | 新增單份 build JSON | Unscheduled | Unscheduled | I012-01 | 模板列；需通過 `check:build-schema`；可搭配 I032-03 發布 |
| I012-03 | I012 | Build 生成流程回饋 | Unscheduled | Unscheduled | I012-02 | 將新增 build 過程中發現的 schema / prompt 問題回寫 `BUILD_JSON.md` 或 `CREATE_BUILD.md` |
| I013-01 | I013 | 資料驗證腳本與命令整合 | Sprint 4 | Deferred | 無 | Task doc: [I013-01](./sprints/Sprint%204/I013-01-data-validation-script.md)。Deferred 2026-05-22；**catalog scope 併入 I029**；build 用 `check:build-schema` |
| I029-01 | I029 | poe2db 抓取 orchestration | Sprint 7 | Done | 無 | PS1 orchestration；新版產物歸到 `data/stage/fetch/`；Catalog Dev 資料管線（選域 / Resume / discover 進度）。**Accept 2026-05-24**。Task doc: [I029-01](./sprints/Sprint%207/I029-01-poe2db-fetch-orchestration.md) |
| I029-02 | I029 | Catalog JSON 清理 | Sprint 7 | Done | I029-01 | 清理 staging → cleaned records + validation summary；Pipeline Tab UI、範圍／語系局部 process、摘要含語系數；新版流程清理不作 gate。**Accept 2026-05-22**。Task doc: [I029-02](./sprints/Sprint%207/I029-02-catalog-json-clean-validate.md) |
| I029-03 | I029 | Catalog DB 對比報告 | Sprint 7 | Done | I029-02 | **Accept 2026-05-24**。新版對比範圍只比較 candidate `catalog.db` 與 runtime `data/catalog.db`；Catalog Dev Diff Tab。Task doc: [I029-03](./sprints/Sprint%207/I029-03-catalog-schema-diff-report.md) |
| I029-04 | I029 | 生成／發布 catalog.db | Sprint 7 | Done | I029-03 | **Accept 2026-05-24**。舊流程：Staging JSON → catalog.db；新版命名改為生成候選 DB + 發布，發布前自動備份。Task doc: [I029-04](./sprints/Sprint%207/I029-04-import-catalog-db.md) |
| ad-hoc-010 | — (I029 pipeline) | areas.json v2 schema（catalog id） | Sprint 7 | Done | I030-02 | `schemaVersion: 2` + poe2db catalog id；`areasInfo_{locale}.json` + `data/schemas/areasInfo.schema.json`。**2026-05-24**（併入 `c753e76`）。Task doc: [ad-hoc-010](./sprints/Sprint%207/ad-hoc-010-areas-json-v2-schema.md) |
| ad-hoc-011 | — (I029 pipeline) | catalog import 全語系 | Sprint 7 | Done | I029-04 | 舊 import 全語系；新版納入「生成候選 DB / 發布」語意，保留 schemaVersion 3 與 `catalog_localized_text`。**2026-05-24**（併入 `c753e76`）。Task doc: [ad-hoc-011](./sprints/Sprint%207/ad-hoc-011-import-all-locales.md) |
| ad-hoc-012 | — (I029 pipeline) | 強制導入 fallback + db-reimport resume + 清理清空按鏈 | Sprint 7 | Done | ad-hoc-011, I029-04 | force 模式以 `sourceLocale → zh-TW → 任一` fallback 補缺 locale；`awaiting-db-reimport` 階段；orphan running auto-resume；清理 tab 清空按鏈；`catalog_json_reimport` CLI 加 `--staging-dir/--catalog-db`。**Conditional Accept 2026-05-24**（併入 `c753e76`）。Task doc: [ad-hoc-012](./sprints/Sprint%207/ad-hoc-012-force-import-and-resume.md) |
| I002-01 | I002 | BD 管理資訊架構 | Sprint 1 | Done | 無 | Task doc: [I002-01 BD management IA](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I002-02 | I002 | BD Manager 雙 binary 與 dev 同啟 | Sprint 2 | Done | I002-01 | Task doc: [I002-02 BD Manager dual binary and dev startup](./sprints/Sprint%202/I002-02-bd-manager-dual-binary-dev.md)。第二 exe（如 `poe2-bd-manager`）、一般視窗配置、Vite 入口；`npm run tauri -- dev` 同時啟動 overlay + manager |
| I002-03 | I002 | BD 列表界面 | Sprint 3 | Done | I002-02 | Task doc: [I002-03 BD list view](./sprints/Sprint%203/I002-03-bd-list-view.md)。瀏覽所有 build 縮略；不含 active build 選擇 |
| I002-04 | I002 | BD 詳情與就地編輯 | Sprint 4 | Done | I002-03 | Task doc: [I002-04 BD detail and structured edit](./sprints/Sprint%204/I002-04-bd-detail-edit.md)。結構化表單；catalog 聯動；`save_build_info` IPC |
| I002-05 | I002 | BD 載入與儲存錯誤狀態 | Sprint 4 | Done | I002-04 | Task doc: [I002-05 BD load and save error states](./sprints/Sprint%204/I002-05-bd-error-states.md)。I002-01 build 狀態 taxonomy |
| I026-01 | I026 | 首次啟動引導 | Sprint 3 | Done | I001-03, I008-02 | Task doc: [I026-01 Onboarding wizard](./sprints/Sprint%203/I026-01-onboarding-wizard.md)。首次 walkthrough、13 步旁註、設定重播、× 退出／─ 浮球；Step 6 移除 Dev 每次 walkthrough 殘留。 |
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
| ad-hoc-004 | — | Overlay UI 分辨率／DPI 顯示不全 | Sprint 5 | Done | 無 | 統一 `overlayWindowLayout/`（DPI logical↔physical、work area 25%×90% max）；智能 resize 門控；手動 resize 關閉智能；卡片預設折疊持久化。Task doc: [ad-hoc-004](./sprints/Sprint%205/ad-hoc-004-overlay-dpi-layout.md) |
| ad-hoc-005 | — | 遊戲前台無法 Alt 互動／拖拽 | Sprint 5 | Deferred | 無 | **Deferred 2026-05-22** — 開發机無法復現；待 feedback 分類 F6／換鍵／Alt 失敗模式後再 Step 4。Task doc: [ad-hoc-005](./sprints/Sprint%205/ad-hoc-005-alt-click-foreground.md) |
| ad-hoc-006 | — | 浮球展開 overlay 位置反直覺 | Sprint 5 | Done | 無 | 最小化浮球 ─ 錨点 + work area clamp；compact 真縮球 + nudge；layout trace log。**Accept 2026-05-22**。Task doc: [ad-hoc-006](./sprints/Sprint%205/ad-hoc-006-floating-ball-restore-placement.md) |
| ad-hoc-007 | — | 全項目 logging 模組與驗收追溯 | Sprint 5 | Done | 無 | 三段式 target；`trace_app_log`；`src/shared/appLog.ts`；BD Manager 獨立 log；workflow 手動驗收 + agent 讀 log。**Accept 2026-05-22**。Task doc: [ad-hoc-007](./sprints/Sprint%205/ad-hoc-007-project-logging-module.md) |
| ad-hoc-008 | — | Overlay Client.txt 原生文件選擇 | Sprint 5 | Done | 無 | 設定 **瀏覽…**（`rfd`）。**Accept 2026-05-23**。Task doc: [ad-hoc-008](./sprints/Sprint%205/ad-hoc-008-client-txt-file-picker.md) |
| ad-hoc-009 | — | Overlay dev 區域卡 hint／rewards 內聯編輯 | Sprint 6 | Done | 無 | devMode 區域卡 header 編輯 toggle（session）；map 改 hint/rewards；town 改上一張 map 的 townHint + town 標簽 rewards；無 config 時在 `areas.json` 創建 entry；自動儲存。**Accept 2026-05-23**。Task doc: [ad-hoc-009](./sprints/Sprint%206/ad-hoc-009-overlay-dev-area-edit.md) |
| ad-hoc-013 | — | 三 app 全 component feature validation + 修復 | Sprint 8 | Done | I030-09, I030-08（軟依賴） | **Accept 2026-05-26 by scope cut**。已修 BD Manager 簡中 catalog 顯示、底材/詞綴 locale-aware 顯示與 Overlay areas dev edit contract；飾品抓取/清洗/DB、剩餘 BD Manager 顯示 polish、draft import 轉換 handoff Sprint 9。Task doc: [ad-hoc-013](./sprints/Sprint%208/ad-hoc-013-component-feature-validation.md) |
| ad-hoc-014 | — (catalog pipeline) | 飾品 item bases 抓取、清洗、生成 DB | Sprint 9 | Done | I029-01, I029-02, I029-04, ad-hoc-013 | **Accept 2026-05-26**。補 rings / belts / amulets item-bases fetch、clean、candidate DB generation；新增 category blacklist；驗證三語 localized text。Task doc: [ad-hoc-014](./sprints/Sprint%209/ad-hoc-014-accessory-item-bases-catalog.md) |
| ad-hoc-015 | — | BD Manager 顯示優化 | Sprint 9 | Deferred | ad-hoc-013 | **Deferred 2026-05-27**。延後處理三語顯示 polish、missing i18n key、raw slug fallback、slot / affix / empty-state 顯示掃描。Task doc: [ad-hoc-015](./sprints/Sprint%209/ad-hoc-015-bd-manager-display-polish.md) |
| ad-hoc-020 | I030 | Overlay Build JSON 1.0 runtime 對齊（persisted transition） | Sprint 9 | Done | I030-09, ad-hoc-019 | **Accept 2026-05-27**。Transition persisted SOT；裝備卡詞綴／upgradeByAffix tier。Task doc: [ad-hoc-020](./sprints/Sprint%209/ad-hoc-020-overlay-build-json-1-0.md) |
| ad-hoc-017 | I032 | BD Manager 標籤切換保留詞綴 | Sprint 9 | Done | I032-04 | **Conditional Accept 2026-05-27**。切換 category 標籤時保留已選擇的 affix chip；新標籤不支援時改為「需要修改」樣式而非刪除。驗收補充：log 對照表與既有 i18n warning 清理轉交 ad-hoc-015。Task doc: [ad-hoc-017](./sprints/Sprint%209/ad-hoc-017-bd-manager-affix-retain-on-tag-switch.md) |
| ad-hoc-019 | I032 | BD Manager transition UI + DnD + Mobalytics shorthand | Sprint 9 | Done | I032-04, ad-hoc-016 | **Accept 2026-05-27**。transition 面板／bucket 排序；pointer 詞綴與 transition 拖拽；`bd-ui-dnd` info log；Mobalytics shorthand conversion。Task doc: [ad-hoc-019](./sprints/Sprint%209/ad-hoc-019-bd-manager-transition-dnd-shorthand.md) |
| ad-hoc-018 | I032 | draft prompt 優化 + draft JSON schema 調整（Sprint 9 延伸） | Sprint 9 | Done | ad-hoc-016 | **Accept 2026-05-27**。prompt／schema 對齊；`prepare_draft_document`；legacy draft 欄位剝離。Task doc: [ad-hoc-018](./sprints/Sprint%209/ad-hoc-018-draft-prompt-schema-refine.md) |

## Sprint History

本區只保留已收尾 sprint。**不使用 `Next Sprint`**；Step 3 sprint planning 確認後，新 plan 直接寫入上方 [Current Sprint](#current-sprint)。

從 [Task List](#task-list) 挑選可並行、可完成的一組 task 排入 sprint；sprint 區塊與 summary 模板見 [sprints/README.md](./sprints/README.md)。若排新 sprint 時 Current 仍有未完成 task，須先 Step 6 收尾、延後移出，或明確寫入「刻意不包含」與後續狀態，不可靜默覆蓋。

#### Sprint 8

Sprint 8 目標：收尾 **I030 全鏈路多語言**——完成 Build JSON 1.0 runtime + migration（I030-09）與 UI chrome i18n 三 app 三 locale baseline（I030-08，**每 binary 獨立 UI locale dropdown**）；ad-hoc-013 對三 app 所有 component 做 feature regression sweep + 修復發現的所有 bug（無上限，剩餘 handoff Sprint 9）。I030 core scope 在本 sprint 完成；I030-05 維持 Deferred。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I030-09 | Build JSON 1.0 runtime + migration | Done | **Accept 2026-05-26**。[Task doc](./sprints/Sprint%208/I030-09-build-json-1-0-runtime.md) |
| I030-08 | UI chrome i18n（三 app 三 locale baseline，每 binary 獨立 locale） | Done | **Accept 2026-05-26**。[Task doc](./sprints/Sprint%208/I030-08-ui-chrome-i18n.md) |
| ad-hoc-013 | 三 app 全 component feature validation + 修復 | Done | **Accept 2026-05-26 by scope cut**；飾品資料、BD Manager 顯示 polish、draft import conversion handoff Sprint 9。[Task doc](./sprints/Sprint%208/ad-hoc-013-component-feature-validation.md) |

本 sprint 刻意不包含：I004-01 / I031-01；I030-05（Deferred）；e2e test infra；I027-02；I011-01 / I012-01；I013-01 / I032-03 / ad-hoc-005（Deferred）。

驗收報告：[Sprint 8 SUMMARY.md](./sprints/Sprint%208/SUMMARY.md)

#### Sprint 7

Sprint 7 目標：完成 **I030 多語言 foundation**：定義全鏈路 locale 架構、catalog 多語資料 schema、build JSON catalog reference schema，使 Overlay、BD Manager、Catalog Dev 能以新 schema 讀取與顯示現有資料。Catalog Dev 新版資料構造流程命名為 **抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布**；所有中間產物放在 data/stage/，生成不 replace runtime DB，發布才自動備份並 replace data/catalog.db。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I030-01 | 全鏈路 locale 架構 | Done | **Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I030-01-locale-architecture.md) |
| I030-02 | Catalog 多語 schema | Done | **Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I030-02-multilingual-data-schema.md) |
| I030-04 | 三 app 多語讀取與顯示 | Done | **Accept 2026-05-25**。[Task doc](./sprints/Sprint%207/I030-04-app-locale-display.md) |
| I030-07 | Build JSON 多語 schema | Done | **Accept 2026-05-25**。[Task doc](./sprints/Sprint%207/I030-07-build-json-locale-schema.md) |
| I027-03 | Catalog Dev 全 domain 瀏覽（新 schema） | Done | **Conditional Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I027-03-catalog-dev-full-domain-browse.md) |
| I027-04 | Catalog Dev 資料流程優化 | Done | **Accept 2026-05-25**。[Task doc](./sprints/Sprint%207/I027-04-catalog-dev-pipeline-workflow.md) |
| I029-01 | poe2db 抓取 orchestration | Done | **Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I029-01-poe2db-fetch-orchestration.md) |
| I029-02 | Catalog JSON 清理 | Done | **Accept 2026-05-22**。[Task doc](./sprints/Sprint%207/I029-02-catalog-json-clean-validate.md) |
| I029-03 | Catalog DB 對比報告 | Done | **Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I029-03-catalog-schema-diff-report.md) |
| I029-04 | 生成／發布 catalog.db | Done | **Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/I029-04-import-catalog-db.md) |
| ad-hoc-010 | areas.json v2 schema（catalog id） | Done | 2026-05-24。[Task doc](./sprints/Sprint%207/ad-hoc-010-areas-json-v2-schema.md) |
| ad-hoc-011 | catalog import 全語系 | Done | 2026-05-24。[Task doc](./sprints/Sprint%207/ad-hoc-011-import-all-locales.md) |
| ad-hoc-012 | 強制導入 fallback + db-reimport resume + 清理清空按鏈 | Done | **Conditional Accept 2026-05-24**。[Task doc](./sprints/Sprint%207/ad-hoc-012-force-import-and-resume.md) |

本 sprint 刻意不包含：I027-02（runtime Catalog Dev DB 編輯 polish）；I004（passives）；I032-03（發布 gate）；I011 大批量補資料；ad-hoc-005（Deferred）。Build JSON 1.0 runtime + migration 在 sprint 進行中 split 為 I030-09。

驗收報告：[Sprint 7 SUMMARY.md](./sprints/Sprint%207/SUMMARY.md)

#### Sprint 6

Sprint 6 目標：启动 **Catalog 基础设施**（第三 dev exe + `--target` 编排）；Overlay **dev 模式**下区域卡可 toggle 编辑 catalog hint／rewards 并自动保存至 `data/areas.json`（无 config 时创建 entry）。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I027-01 | Catalog Dev 第三 exe 与 dev `--target` | Done | [Task doc](./sprints/Sprint%206/I027-01-catalog-dev-exe.md) |
| ad-hoc-009 | Overlay dev 区域卡 hint／rewards 内联编辑 | Done | [Task doc](./sprints/Sprint%206/ad-hoc-009-overlay-dev-area-edit.md) |

本 sprint 刻意不包含：I027-02（Catalog DB 全量编辑 UI）；I029-01（poe2db 流水线）；I004（passives）；I030（locale）；I032-03（发布 gate）；I011 大批量补资料；ad-hoc-005（Deferred）。

驗收報告：[Sprint 6 SUMMARY.md](./sprints/Sprint%206/SUMMARY.md)

#### Sprint 5

Sprint 5 目標：Overlay 體驗热修（DPI／浮球／logging／Client.txt 選檔）+ **I032 AI build 入庫 v1**（對外 prompt + BD Manager **draft 管道**）。**I032-03** 發布、**ad-hoc-005** Alt 互動已 **Deferred**。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I032-01 | AI build prompt pack | Done | [Task doc](./sprints/Sprint%205/I032-01-ai-build-prompt-pack.md) |
| I032-02 | Draft 檢視與編輯（`.drafts/`） | Done | [Task doc](./sprints/Sprint%205/I032-02-draft-view-edit.md) |
| ad-hoc-004 | Overlay UI 分辨率／DPI 顯示不全 | Done | [Task doc](./sprints/Sprint%205/ad-hoc-004-overlay-dpi-layout.md) |
| ad-hoc-006 | 浮球展開 overlay 位置反直覺 | Done | [Task doc](./sprints/Sprint%205/ad-hoc-006-floating-ball-restore-placement.md) |
| ad-hoc-007 | 全项目 logging 模组与验收追溯 | Done | [Task doc](./sprints/Sprint%205/ad-hoc-007-project-logging-module.md) |
| ad-hoc-008 | Overlay Client.txt 原生文件選擇 | Done | [Task doc](./sprints/Sprint%205/ad-hoc-008-client-txt-file-picker.md) |
| I032-03 | 發布 gate（draft → published） | Deferred | [Task doc](./sprints/Sprint%205/I032-03-publish-gate.md) — 待 schema v3 + I030 |
| ad-hoc-005 | 遊戲前台無法 Alt 互動／拖拽 | Deferred | [Task doc](./sprints/Sprint%205/ad-hoc-005-alt-click-foreground.md) |

本 sprint 刻意不包含：I004（passives）；I027／I029（catalog）；I030（locale）；I031（計時）；I011／I012 資料擴充；I013-01（Deferred）。

驗收報告：[Sprint 5 SUMMARY.md](./sprints/Sprint%205/SUMMARY.md)

#### Sprint 4

Sprint 4 目標：讓 BD Manager 從「只讀列表」推進到 **結構化詳情編輯**（欄位與 **catalog.db** 聯動），並補齊載入／儲存錯誤 UX。**I013-01** 已 Deferred（`data/` 遷 DB 後再定驗證範圍）；build schema 維護沿用 `npm run check:build-schema`。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I002-04 | BD 詳情與就地編輯 | Done | [Task doc](./sprints/Sprint%204/I002-04-bd-detail-edit.md) |
| I002-05 | BD 載入與儲存錯誤狀態 | Done | [Task doc](./sprints/Sprint%204/I002-05-bd-error-states.md) |
| I013-01 | 資料驗證腳本與命令整合 | Deferred | [Task doc](./sprints/Sprint%204/I013-01-data-validation-script.md) |

本 sprint 刻意不包含：I004-*；I011-* / I012-*（I013-01 Deferred）；Overlay 新功能；passives 驗證（I004-05）。

驗收報告：[Sprint 4 SUMMARY.md](./sprints/Sprint%204/SUMMARY.md)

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
