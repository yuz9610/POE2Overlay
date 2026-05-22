# Sprint Planning

> 本文件追蹤已通過 brainstorm review 的 **Above the line** items，並規劃它們是否進入 sprint。  
> 初步 idea、review 理由與 rejected / below the line 決策見 [BRAINSTORM.md](./BRAINSTORM.md)。

## 文件定位

| 文件 | 職責 |
|------|------|
| [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md) | 定義 idea → sprint → task → 驗收 → commit 的流程規則 |
| [BRAINSTORM.md](./BRAINSTORM.md) | 記錄初步 idea、review 結果與決策理由 |
| 本文件 | 追蹤 Above the line items、安排 sprint、記錄 progress |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 技術單一真相來源，包含 IPC、模組與資料流 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 玩家可見功能的使用說明 |
| [BUILD_JSON.md](./BUILD_JSON.md) | Build JSON schema 單一真相來源 |

## Planning Rules

完整流程規則見 [PROJECT_WORKFLOW.md](./PROJECT_WORKFLOW.md)。本文件只追蹤狀態。

重點摘要：

1. 本文件只收 `BRAINSTORM.md` 中 `Above the line` 的 items。
2. Sprint 只收目前可以完成、scope 與驗收方式明確的 task。
3. 不要為了形式拆分具體 item；若 item 已清楚到可以一次實作與驗收，維持單一 task。
4. 只有 idea 很大、很虛、需要先定義產品／資料／技術邊界，或存在獨立設計風險、schema / IPC / IA / migration 邊界、可獨立驗收的前置決策時，才拆成多個 task。
5. `Dependencies` 欄只放硬依賴 task ID 或 `無`；不寫「建議先完成」「可選」「最好先做」等模糊條件。若一個 task 真的很需要另一個 task 先完成，就列為 dependency。
6. Task List 寫回後必須是確定內容；未確認的 scope、dependency 或驗收方式先回到 Step 2 proposal，不寫入正式表格。
7. 每個排入 sprint 的 task 都需要 task doc；章節格式見 [sprints/README.md § Task doc 章節](./sprints/README.md#task-doc-章節)，規劃 skeleton 可參考 [sprints/TASK_TEMPLATE.md](./sprints/TASK_TEMPLATE.md)。
8. **Sprint planning（Step 3）確認後**，新 sprint 直接寫入 [Current Sprint](#current-sprint)，不使用 `Next Sprint`；task 狀態為 `Planned`，Step 4 開始執行才改 `In progress`。
9. 文檔同步、驗證命令與 task doc 成果回填都是完成條件。
10. Task 程式：**Step 4 不 commit**；**Step 5 `Accept` 確認後**才 commit（含 diagnostic log 清理）。Workflow 文件 commit 與 pattern 見 [PROJECT_WORKFLOW.md § Commit Message](./PROJECT_WORKFLOW.md#commit-message)、[§ Diagnostic logging](./PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)。

## Item Status

| 狀態 | 意義 |
|------|------|
| `Unscheduled` | 已通過 review，但尚未安排 sprint |
| `Started` | 已完成部分 foundation / decision task，但 parent item 尚未完成 |
| `Planned` | 已排入未來 sprint |
| `In progress` | 正在實作 |
| `Done` | 已完成 |
| `Deferred` | 仍有價值，但暫緩安排 |
| `Blocked` | 有依賴、資料或設計問題，暫不能做 |

## Item Priority

| Priority | 意義 |
|----------|------|
| `P0` | 近期 sprint 優先處理或解鎖大量後續工作的項目 |
| `P1` | 核心價值但可在基礎穩定後做 |
| `P2` | 明確有價值但不阻塞主線 |

## Above The Line Items

本區記錄拆分前的 parent-level item；具體可排 sprint 的工作在 [Task List](#task-list) 追蹤。

| ID | Name | Description | Status | Priority |
|----|------|-------------|--------|----------|
| I001 | Client.txt 連線健康狀態 | 首次啟動與日常使用時，用主畫面紅／黃／綠狀態點讓使用者一眼知道 `Client.txt` 是否正常；有問題時點擊進設定頁，只顯示未設定、路徑無效或需重啟／重新儲存等可行動原因，技術性的 watcher 狀態留給 log / Dev。 | Started | P0 |
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；編輯時可查看區域 catalog 輔助填 `extraHints`；Overlay 對 build 只讀。 | Started | P0 |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦；第一版只做文字步驟、關鍵節點或等級段，不做完整互動天賦樹。 | Unscheduled | P1 |
| I008 | Profile Build | 每個 profile 綁定自己的 `buildFile`，換角或手動切 profile 時自動載入對應 build 並重載 area hints。 | Started | P0 |
| I009 | 浮球 Hint | Overlay 最小化為浮球時，每次換區短暫彈出當前地圖 hint，並可設定開關與顯示時長。 | Unscheduled | P2 |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Unscheduled | P2 |
| I011 | 區域資料 | Long-running item：逐步補全 `areas.json`，包含 ACT 後續、終局、Boss／關鍵戰機制一句提示、城鎮與野外 hint；每批資料需可獨立驗收。 | Unscheduled | P1 |
| I012 | 更多 BD | Long-running item：在 `data/build/` 持續增加更多可選 build JSON；每份 build 單獨追蹤、驗證與驗收。 | Unscheduled | P1 |
| I013 | 資料驗證 | 用腳本檢查 build schema、區域名、文案長度、天賦段落等資料問題。 | Unscheduled | P0 |
| I026 | 首次啟動引導 | 第一次啟動的分步引導：開遊戲寫入日誌、偵測或填 `Client.txt`、可選 BD、透明度與浮球說明等。 | Unscheduled | P1 |

## Task List

本區追蹤拆分後的具體 task。`parentId` 對應上方 Above The Line item ID；sprint 只安排 Task List 中的 task。

| ID | parentId | Name | Sprint | Status | Dependencies | Notes |
|----|----------|------|--------|--------|--------------|-------|
| I001-01 | I001 | Watcher 狀態與錯誤 taxonomy | Sprint 1 | Done | 無 | Task doc: [I001-01 Watcher status taxonomy](./sprints/Sprint%201/I001-01-watcher-status-taxonomy.md) |
| I001-02 | I001 | 設定頁監聽狀態顯示 | Sprint 1 | Done | I001-01 | Task doc: [I001-02 Settings watcher status](./sprints/Sprint%201/I001-02-settings-watcher-status.md)。已完成第一版；依最新產品方向重新評估後，不 rollback，但後續需簡化 UI 與文案。 |
| I001-03 | I001 | Client.txt 健康狀態指示器與診斷簡化 | Sprint 2 | Done | I001-01, I001-02 | Task doc: [I001-03 Client.txt health indicator](./sprints/Sprint%202/I001-03-client-txt-health-indicator.md)。單一後續 task：Overlay header 左上角紅／黃／綠 indicator；紅色點擊開啟設定頁診斷；設定頁正常狀態極簡、有問題時只顯示可行動原因；最近事件降噪；同步 `USER_GUIDE.md` 與必要的 `ARCHITECTURE.md`。 |
| I002-01 | I002 | BD 管理資訊架構 | Sprint 1 | Done | 無 | Task doc: [I002-01 BD management IA](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I002-02 | I002 | BD Manager 雙 binary 與 dev 同啟 | Sprint 2 | Done | I002-01 | Task doc: [I002-02 BD Manager dual binary and dev startup](./sprints/Sprint%202/I002-02-bd-manager-dual-binary-dev.md)。第二 exe（如 `poe2-bd-manager`）、一般視窗配置、Vite 入口；`npm run tauri -- dev` 同時啟動 overlay + manager |
| I002-03 | I002 | BD 列表界面 | Unscheduled | Unscheduled | I002-02 | 瀏覽所有 build 縮略；不含 active build 選擇 |
| I002-04 | I002 | BD 詳情與就地編輯 | Unscheduled | Unscheduled | I002-03 | 詳情展示、同頁編輯、寫回 `data/build/`（含 save IPC）；編輯時可查看區域 catalog 與本 BD 的 `extraHints` 脈絡，不另設 I003 區域查詢 task。 |
| I002-05 | I002 | BD 載入與儲存錯誤狀態 | Unscheduled | Unscheduled | I002-03, I002-04 | 空目錄、JSON 解析失敗、儲存失敗等 |
| I004-01 | I004 | `passives[]` v1 schema 決策 | Unscheduled | Unscheduled | 無 | 定義第一版語意並同步 `BUILD_JSON.md`，必要時同步 `CREATE_BUILD.md` |
| I004-02 | I004 | Passives 型別與 build parsing | Unscheduled | Unscheduled | I004-01 | 更新 Rust / TS 型別與讀取路徑，保持與 build JSON schema 對齊 |
| I004-03 | I004 | Passives 卡片渲染 | Unscheduled | Unscheduled | I004-02 | 在現有 Passives 卡顯示文字步驟、關鍵節點或等級段 |
| I004-04 | I004 | Passives 範例資料 | Unscheduled | Unscheduled | I004-01 | 補至少一份 build 的 `passives[]` 示例，供 UI 與驗證使用；範例資料可先補，但完整驗收需等 I004-03 能渲染後完成 |
| I004-05 | I004 | Passives 驗證規則 | Unscheduled | Unscheduled | I004-01, I013-01 | 在資料驗證腳本中加入天賦段落檢查。 |
| I008-01 | I008 | Profile build 遷移語意 | Sprint 1 | Done | 無 | Task doc: [I008-01 Profile build migration semantics](./sprints/Sprint%201/I008-01-profile-build-migration-semantics.md) |
| I008-02 | I008 | Profile build schema、切換與設定 UI | Sprint 2 | Done | I008-01 | Task doc: [I008-02 Profile build schema switching settings UI](./sprints/Sprint%202/I008-02-profile-build-schema-switching-settings-ui.md)。單一後續 task：擴 profile `buildFile` schema、Rust/TS 型別與 IPC payload；舊 `settings.buildFile` migration；換角或手動切 profile 時載入對應 build 並 reload area hints；設定頁 Profile 區作為唯一選 BD 入口；同步 `USER_GUIDE.md`、`ARCHITECTURE.md` 與 migration note。 |
| I009-01 | I009 | 浮球換區 hint | Unscheduled | Unscheduled | 無 | 單一 task：定義 enabled、duration、是否包含 BD `extraHints`、完整 overlay 展開時抑制 toast；新增 settings schema/UI；`isCompact` 時收到 `area-changed` 短暫彈出 hint；定義無 hint 與 `showWhenNoHint` 行為；同步玩家與架構文檔。 |
| I010-01 | I010 | Overlay 熱鍵 | Sprint 2 | Done | 無 | Task doc: [I010-01 Overlay hotkey](./sprints/Sprint%202/I010-01-overlay-hotkey.md)。單一 task：在實作前先於 task doc 決定 window-focused 或 global shortcut；實作快速顯示、隱藏或恢復 overlay；若採 global shortcut，包含 Tauri capability / Rust 註冊 / 設定項；同步 `USER_GUIDE.md` 與必要的 `ARCHITECTURE.md`。 |
| I011-01 | I011 | 區域資料補全範圍切分 | Unscheduled | Unscheduled | I013-01 | 決定按 Act、終局或資料類型分批；定義抽樣驗證方式 |
| I011-02 | I011 | ACT 後續區域補全 | Unscheduled | Unscheduled | I011-01 | 補 `areas.json` ACT 後續區域、城鎮與野外 hint |
| I011-03a | I011 | ACT Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-02 | 為 ACT 重要 Boss 或關鍵戰加入一句提示，不另開新模組 |
| I011-03b | I011 | 終局 Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-04 | 為終局重要 Boss 或關鍵戰加入一句提示；可視資料量再拆更小批次 |
| I011-04 | I011 | 終局區域資料補全 | Unscheduled | Unscheduled | I011-01 | 補終局相關區域與提示；可視資料量再拆更小批次 |
| I012-01 | I012 | Build 候選清單與優先順序 | Unscheduled | Unscheduled | I013-01 | 決定要新增哪些 build archetype、語言、來源與最低內容標準 |
| I012-02 | I012 | 新增單份 build JSON | Unscheduled | Unscheduled | I012-01, I013-01 | 模板列；新增 build 時複製為 I012-02a、I012-02b 等並改名稱，每份 build 單獨追蹤且需通過 schema 與文案檢查 |
| I012-03 | I012 | Build 生成流程回饋 | Unscheduled | Unscheduled | I012-02 | 將新增 build 過程中發現的 schema / prompt 問題回寫 `BUILD_JSON.md` 或 `CREATE_BUILD.md`；排 sprint 時依賴實際複製出的 I012-02a / I012-02b 等 build task。 |
| I013-01 | I013 | 資料驗證腳本與命令整合 | Unscheduled | Unscheduled | 無 | 單一 task：檢查 JSON parse、UTF-8/LF/無 BOM、基本檔案存在、area 名稱/文案/priority、build schema/stages/gear/skillLinks/`extraHints` 指向區域；整合 npm script；同步 README / ARCHITECTURE。 |
| I026-01 | I026 | 首次啟動引導 | Unscheduled | Unscheduled | I001-03, I008-02 | 單一 task：定義 `onboardingCompleted`、略過、完成與從設定重新開啟語意；建立 wizard shell；包含 Client.txt 設定、可選 BD、透明度說明；完成/略過持久化；避免複製日常排查精靈。浮球換區 hint 說明不在本 task scope。 |

## Sprints

`## Sprints` 下只保留 **Current Sprint**（進行中）與 **Previous Sprints**（已收尾）。**不使用 `Next Sprint`**；Step 3 sprint planning 確認後，新 plan 直接寫入 Current Sprint。

從 [Task List](#task-list) 挑選可並行、可完成的一組 task 排入 sprint；格式見下方 [Sprint 區塊格式](#sprint-區塊格式)。

## Sprint Documentation

每一個 sprint 都在 `docs/sprints/` 下建立資料夾 `Sprint X`。每個排入該 sprint 的 task 都必須有獨立 task doc，章節格式見 [sprints/README.md](./sprints/README.md)。

Sprint 結束時（Step 6），在該資料夾新增或更新 `SUMMARY.md`，並將 sprint 從 Current 移入 Previous Sprints。

## Sprint 區塊格式

Step 3 寫入 **Current Sprint**、Step 6 寫入 **Previous Sprints** 時，必須使用下列結構（欄位名稱與順序固定，內容依 sprint 填寫）：

```markdown
#### Sprint X

Sprint X 目標：<一段話描述本 sprint 要達成的 outcome>

並行方式：<哪些 task 可並行、哪些有硬依賴順序>

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| Ixxx-yy | <task 短名稱> | Planned / In progress / Done | [Task doc](./sprints/Sprint%20X/Ixxx-yy-slug.md) |

本 sprint 刻意不包含：<未納入的 task ID 與簡短原因>
```

規則：

- **Planning（Step 3）**：進度表 `Progress` 與 Task List `Status` 為 `Planned`；勿在 planning 標 `In progress` 或 `Done`。
- **Execute（Step 4）**：開始的 task 改為 `In progress`（進度表與 Task List 同步）。
- **Accept（Step 5）**：驗收通過的 task 改為 `Done`。
- **Summary（Step 6）**：整段 sprint 移入 `### Previous Sprints`，Current 改為「無」；該 sprint 末行加 `驗收報告：[Sprint X SUMMARY.md](./sprints/Sprint%20X/SUMMARY.md)`。
- 若排新 sprint 時 Current 仍有未完成 task，須先 Step 6 收尾、延後移出，或明確寫入「刻意不包含」與後續狀態，不可靜默覆蓋。

### Current Sprint

無

### Previous Sprints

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
