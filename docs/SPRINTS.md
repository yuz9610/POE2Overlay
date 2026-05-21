# Sprint Planning

> 本文件追蹤已通過 brainstorm review 的 **Above the line** items，並規劃它們是否進入 sprint。  
> 初步 idea、review 理由與 rejected / below the line 決策見 [BRAINSTORM.md](./BRAINSTORM.md)。

## 文件定位

| 文件 | 職責 |
|------|------|
| [BRAINSTORM.md](./BRAINSTORM.md) | 記錄初步 idea、review 結果與決策理由 |
| 本文件 | 追蹤 Above the line items、安排 sprint、記錄 progress |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | 技術單一真相來源，包含 IPC、模組與資料流 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 玩家可見功能的使用說明 |
| [BUILD_JSON.md](./BUILD_JSON.md) | Build JSON schema 單一真相來源 |

## Planning Principles

1. **只規劃已通過 review 的 items**：本文件只收 `Above the line` items；`New` / `Needs evidence` / `Below the line` / `Rejected` 留在 brainstorm。
2. **Sprint 只收目前可以完成的 items**：若需求、資料來源、schema、技術邊界或驗證方式仍不清楚，先保持 `Unscheduled` 或 `Blocked`。
3. **大 item 先拆成可完成的 sub-items**：若 parent item 太大，使用 `Ixxx-01`、`Ixxx-02` 這類 ID 拆分；sprint 優先安排 sub-item，而不是籠統 parent item。
4. **同一個 sprint 內 items 應盡量互相獨立**：如果 B 必須等 A 完成才能開始，通常不要把 A 與 B 放進同一個 sprint。
5. **允許小型前置與主工作同 sprint**：若前置工作只是局部決策、schema 小調整或文檔定案，可以和主工作放一起，但必須在 Notes 說明。
6. **排進 sprint 前要明確 planning input**：每個 item 應知道需求、scope、驗證方式、成功標準，以及需要同步哪些文檔。
7. **資料擴張前先考慮驗證能力**：當 item 會增加大量 JSON、區域、BD 或 schema 複雜度時，優先確認是否需要驗證腳本或抽樣規則。
8. **UI 工作不早於資料語意**：若 UI 顯示依賴 build schema、settings schema、profile schema 或 IPC payload，先定清楚資料語意。
9. **文檔同步屬於完成條件**：玩家可見功能同步 `USER_GUIDE.md`；IPC、模組、資料流或設定變更同步 `ARCHITECTURE.md`；Build JSON schema 變更同步 `BUILD_JSON.md` 與必要時 `CREATE_BUILD.md`。
10. **已排 sprint 的 item 可以移回未安排**：若 scope 變大、依賴浮現或驗證方式不清楚，可以改回 `Unscheduled`，但要留下原因。
11. **每個排入 sprint 的 task 必須有 task 文檔**：在 `docs/sprints/Sprint X/` 下建立一個獨立 `.md`，並在 Task List / Sprint 表格連結。task 文檔本身是驗收條件之一。
12. **Task 文檔保留決策與成果脈絡**：task 文檔需包含需求、scope、驗證方式、成功標準、需同步文檔、dependency task 文檔連結、設計或設計文檔連結、決策記錄與最後成果。

## Item Status

| 狀態 | 意義 |
|------|------|
| `Unscheduled` | 已通過 review，但尚未安排 sprint |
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
| I001 | Client.txt 連線健康狀態 | 首次啟動與日常使用時，用主畫面紅／黃／綠狀態點讓使用者一眼知道 `Client.txt` 是否正常；有問題時點擊進設定頁，只顯示未設定、路徑無效或需重啟／重新儲存等可行動原因，技術性的 watcher 狀態留給 log / Dev。 | Unscheduled | P0 |
| I002 | BD 管理 | 獨立 **PoE2 BD Manager**（第二 exe）：瀏覽、詳情、編輯 `data/build/*.json`；Overlay 對 build 只讀。 | Unscheduled | P0 |
| I003 | 區域查詢 | BD 編輯時查看區域 catalog 與該 BD override，輔助填寫 `extraHints`；嵌在 BD Manager 詳情頁，不做獨立大模組。 | Unscheduled | P2 |
| I004 | 天賦支持 | 在 build 中描述 leveling 天賦；第一版只做文字步驟、關鍵節點或等級段，不做完整互動天賦樹。 | Unscheduled | P1 |
| I008 | Profile Build | 每個 profile 綁定自己的 `buildFile`，換角或手動切 profile 時自動載入對應 build 並重載 area hints。 | Unscheduled | P0 |
| I009 | 浮球 Hint | Overlay 最小化為浮球時，每次換區短暫彈出當前地圖 hint，並可設定開關與顯示時長。 | Unscheduled | P2 |
| I010 | Overlay 熱鍵 | 用快捷鍵快速顯示、隱藏或恢復 overlay。 | Unscheduled | P2 |
| I011 | 區域資料 | 補全 `areas.json`：ACT 後續、終局、Boss／關鍵戰機制一句提示、城鎮與野外 hint。 | Unscheduled | P1 |
| I012 | 更多 BD | 在 `data/build/` 增加更多可選 build JSON。 | Unscheduled | P1 |
| I013 | 資料驗證 | 用腳本檢查 build schema、區域名、文案長度、天賦段落等資料問題。 | Unscheduled | P0 |
| I026 | 首次啟動引導 | 第一次啟動的分步引導：開遊戲寫入日誌、偵測或填 `Client.txt`、可選 BD、透明度與浮球說明等。 | Unscheduled | P1 |

## Task List

本區追蹤拆分後的具體 task。`parentId` 對應上方 Above The Line item ID；sprint 只安排 Task List 中的 task。

| ID | parentId | Name | Sprint | Status | Dependencies | Notes |
|----|----------|------|--------|--------|--------------|-------|
| I001-01 | I001 | Watcher 狀態與錯誤 taxonomy | Sprint 1 | Done | 無 | Task doc: [I001-01 Watcher status taxonomy](./sprints/Sprint%201/I001-01-watcher-status-taxonomy.md) |
| I001-02 | I001 | 設定頁監聽狀態顯示 | Sprint 1 | Done | I001-01 | Task doc: [I001-02 Settings watcher status](./sprints/Sprint%201/I001-02-settings-watcher-status.md)。已完成第一版；依最新產品方向重新評估後，不 rollback，但後續需簡化 UI 與文案。 |
| I001-03 | I001 | Header Client.txt 狀態指示器 | Unscheduled | Unscheduled | I001-01, I001-02 | Overlay header 左上角新增紅／黃／綠 indicator：綠色代表正常讀到事件，黃色代表 Client.txt 可用但本次啟動尚無新事件，紅色代表需處理；紅色點擊開啟設定頁診斷。 |
| I001-04 | I001 | 設定頁 Client.txt 診斷簡化 | Unscheduled | Unscheduled | I001-03 | 設定頁不再展示 watcher 術語或重複路徑；正常狀態極簡，有問題時只顯示未設定、路徑無效、需重新儲存／重啟等原因與下一步。 |
| I001-05 | I001 | 最近事件顯示降噪 | Unscheduled | Unscheduled | I001-04 | 決定最近區域／角色／時間在何處顯示；正常狀態不強制展示冗長 timestamp 與 disclaimer，可保留在 Dev 或折疊資訊中。 |
| I001-06 | I001 | Client.txt 健康狀態文檔同步 | Unscheduled | Unscheduled | I001-03, I001-04, I001-05 | 更新 `USER_GUIDE.md` 與必要的 `ARCHITECTURE.md`，統一使用 Client.txt 連線健康狀態語言，避免玩家文檔暴露 watcher 細節。 |
| I002-01 | I002 | BD 管理資訊架構 | Sprint 1 | Done | 無 | Task doc: [I002-01 BD management IA](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I002-02 | I002 | BD Manager 雙 binary 與 dev 同啟 | Unscheduled | Unscheduled | I002-01 | 第二 exe（如 `poe2-bd-manager`）、一般視窗配置、Vite 入口；`npm run tauri -- dev` 同時啟動 overlay + manager |
| I002-03 | I002 | BD 列表界面 | Unscheduled | Unscheduled | I002-02 | 瀏覽所有 build 縮略；不含 active build 選擇 |
| I002-04 | I002 | BD 詳情與就地編輯 | Unscheduled | Unscheduled | I002-03 | 詳情展示、同頁編輯、寫回 `data/build/`（含 save IPC） |
| I002-05 | I002 | BD 載入與儲存錯誤狀態 | Unscheduled | Unscheduled | I002-03, I002-04 | 空目錄、JSON 解析失敗、儲存失敗等 |
| I003-01 | I003 | Area query payload 語意 | Unscheduled | Unscheduled | I002-01 | 編輯中 BD 上下文：base hint、town hint、rewards、該 BD `extraHints`、collections |
| I003-02 | I003 | Area query IPC | Unscheduled | Unscheduled | I003-01 | 新增 Rust command 與 BD Manager 前端 wrapper |
| I003-03 | I003 | BD 詳情頁區域面板 | Unscheduled | Unscheduled | I003-02, I002-04 | 選區域、顯示 catalog 與 override；嵌在詳情／編輯頁 |
| I003-04 | I003 | 區域面板 override 與 collection 整合 | Unscheduled | Unscheduled | I003-03 | 對照 Must collection 與編輯中 BD 的 extraHints |
| I004-01 | I004 | `passives[]` v1 schema 決策 | Unscheduled | Unscheduled | 無 | 定義第一版語意並同步 `BUILD_JSON.md`，必要時同步 `CREATE_BUILD.md` |
| I004-02 | I004 | Passives 型別與 build parsing | Unscheduled | Unscheduled | I004-01 | 更新 Rust / TS 型別與讀取路徑，保持與 build JSON schema 對齊 |
| I004-03 | I004 | Passives 卡片渲染 | Unscheduled | Unscheduled | I004-02 | 在現有 Passives 卡顯示文字步驟、關鍵節點或等級段 |
| I004-04 | I004 | Passives 範例資料 | Unscheduled | Unscheduled | I004-01 | 補至少一份 build 的 `passives[]` 示例，供 UI 與驗證使用；範例資料可先補，但完整驗收需等 I004-03 能渲染後完成 |
| I004-05 | I004 | Passives 驗證規則 | Unscheduled | Unscheduled | I004-01, I013-03 | 在 build 驗證腳本中加入天賦段落檢查；I013-04 完成後一併整合命令 |
| I008-01 | I008 | Profile build 遷移語意 | Sprint 1 | Done | 無 | Task doc: [I008-01 Profile build migration semantics](./sprints/Sprint%201/I008-01-profile-build-migration-semantics.md) |
| I008-02 | I008 | Profile build schema 與型別 | Unscheduled | Unscheduled | I008-01 | 擴 `data/profile/*.json` schema、Rust profile 結構、TS 型別與 IPC payload |
| I008-03 | I008 | Profile 切換自動切 build | Unscheduled | Unscheduled | I008-02 | 日誌換角或手動切 profile 時自動載入 build 並 reload area hints |
| I008-04 | I008 | Profile 綁 BD 設定 UI | Unscheduled | Unscheduled | I008-03 | **唯一**選 BD 入口：設定頁 Profile 區寫入 `profile.buildFile`；BD Manager 不提供綁定 |
| I008-05 | I008 | Profile build 文檔與 migration note | Unscheduled | Unscheduled | I008-04 | 同步 `USER_GUIDE.md`、`ARCHITECTURE.md` 與必要的遷移說明 |
| I009-01 | I009 | 浮球 hint 設定語意 | Unscheduled | Unscheduled | 無 | 決定 enabled、duration、是否包含 BD `extraHints`、完整 overlay 展開時是否抑制 toast |
| I009-02 | I009 | 浮球 hint settings schema 與 UI | Unscheduled | Unscheduled | I009-01 | 新增 AppSettings 欄位與 Settings UI；同步 `USER_GUIDE.md`，若 settings schema 改變則同步 `ARCHITECTURE.md` |
| I009-03 | I009 | Compact mode 換區 toast | Unscheduled | Unscheduled | I009-02 | `isCompact` 時收到 `area-changed` 短暫彈出 hint，完整 overlay 展開時不重複 |
| I009-04 | I009 | 無 hint 與 `showWhenNoHint` 行為 | Unscheduled | Unscheduled | I009-03 | 定義並驗證無自訂 hint、空 `extraHints`、`showWhenNoHint` 關閉時的顯示規則 |
| I010-01 | I010 | 熱鍵 scope spike | Unscheduled | Unscheduled | 無 | 決定一般視窗快捷鍵或 Tauri global shortcut；遊戲焦點下生效需 global shortcut |
| I010-02 | I010 | Window-focused shortcut | Unscheduled | Unscheduled | I010-01 | overlay focus 內快速顯示、隱藏或恢復 |
| I010-03 | I010 | Global shortcut 實作 | Unscheduled | Unscheduled | I010-01 | 若採 global shortcut，新增 Tauri capability / Rust 註冊 / 設定項 |
| I010-04a | I010 | Window shortcut 設定與文檔 | Unscheduled | Unscheduled | I010-02 | 若 I010-01 決定採 window-focused shortcut，更新 Settings UI 與 `USER_GUIDE.md` |
| I010-04b | I010 | Global shortcut 設定與文檔 | Unscheduled | Unscheduled | I010-03 | 若 I010-01 決定採 global shortcut，更新 Settings UI、`USER_GUIDE.md` 與必要的 `ARCHITECTURE.md` |
| I011-01 | I011 | 區域資料補全範圍切分 | Unscheduled | Unscheduled | I013-02 建議先完成 | 決定按 Act、終局或資料類型分批；定義抽樣驗證方式 |
| I011-02 | I011 | ACT 後續區域補全 | Unscheduled | Unscheduled | I011-01 | 補 `areas.json` ACT 後續區域、城鎮與野外 hint |
| I011-03a | I011 | ACT Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-02 | 為 ACT 重要 Boss 或關鍵戰加入一句提示，不另開新模組 |
| I011-03b | I011 | 終局 Boss／關鍵戰機制提示 | Unscheduled | Unscheduled | I011-04 | 為終局重要 Boss 或關鍵戰加入一句提示；可視資料量再拆更小批次 |
| I011-04 | I011 | 終局區域資料補全 | Unscheduled | Unscheduled | I011-01 | 補終局相關區域與提示；可視資料量再拆更小批次 |
| I012-01 | I012 | Build 候選清單與優先順序 | Unscheduled | Unscheduled | I013-03 建議先完成 | 決定要新增哪些 build archetype、語言、來源與最低內容標準 |
| I012-02 | I012 | 新增單份 build JSON | Unscheduled | Unscheduled | I012-01, I013-03 | 模板列；新增 build 時複製為 I012-02a、I012-02b 等並改名稱，每份 build 單獨追蹤且需通過 schema 與文案檢查 |
| I012-03 | I012 | Build 生成流程回饋 | Unscheduled | Unscheduled | 至少一個 I012-02x | 將新增 build 過程中發現的 schema / prompt 問題回寫 `BUILD_JSON.md` 或 `CREATE_BUILD.md`；排 sprint 時改依賴實際 build item |
| I013-01 | I013 | Core JSON validator | Unscheduled | Unscheduled | 無 | 檢查 JSON parse、UTF-8/LF/無 BOM、基本檔案存在與可讀性 |
| I013-02 | I013 | Area validator | Unscheduled | Unscheduled | I013-01 | 檢查區域名、空 hint、文案長度、priority 與 collection task 基本一致性 |
| I013-03 | I013 | Build validator | Unscheduled | Unscheduled | I013-01 | 檢查 build schema、stages、gear、skillLinks、`extraHints` 指向區域 |
| I013-04 | I013 | Validator scripts 文檔與命令整合 | Unscheduled | Unscheduled | I013-02, I013-03 | 更新開發命令、README / ARCHITECTURE 必要說明；若新增 npm script 需同步文檔 |
| I026-01 | I026 | Onboarding state schema | Unscheduled | Unscheduled | 無 | 定義 `onboardingCompleted`、略過、完成與從設定重新開啟的語意 |
| I026-02 | I026 | Wizard shell 與完成流程 | Unscheduled | Unscheduled | I026-01 | 建立分步引導 UI、完成/略過/返回流程與持久化 |
| I026-03 | I026 | Client.txt 設定 step | Unscheduled | Unscheduled | I026-02, I001-02 建議先完成 | 引導開啟遊戲寫入日誌、偵測或填入 `Client.txt`；若 I001-02 已完成則重用設定頁元件，否則抽出可共享元件，避免 wizard 與日常設定兩套介面 |
| I026-04 | I026 | 可選 BD step | Unscheduled | Unscheduled | I026-02, I008-04 建議先完成 | 引導在 Profile 綁 BD；不依賴 BD Manager |
| I026-05 | I026 | 透明度與浮球說明 step | Unscheduled | Unscheduled | I026-02, I009-01 建議先完成 | 引導透明度與浮球 hint 設定，不重做日常排查精靈 |

## Sprints

Sprint 列表採倒敘維護：下一個 sprint 在最上方，其次是當前 sprint，最後才是之前的 sprint。  
從 Task List 中挑選可並行、可完成的一組 task 排入 sprint。

## Sprint Documentation Workflow

每一個 sprint 都在 `docs/sprints/` 下建立一個資料夾，命名為 `Sprint X`。每個排入該 sprint 的 task 都必須在該 sprint 資料夾下有一份獨立 task 文檔；該文檔是 task 完成與驗收的一部分。

Task 文檔至少包含：

| Section | 內容 |
|---------|------|
| `需求` | 使用者或維護者需要解決的問題，以及此 task 為何存在 |
| `Scope` | 本 task 做什麼、不做什麼 |
| `驗證方式` | 如何確認功能、資料或文檔符合預期 |
| `成功標準` | task 可標為 `Done` 的條件 |
| `需要同步哪些文檔` | 需要同步的 `USER_GUIDE.md`、`ARCHITECTURE.md`、`BUILD_JSON.md`、`CREATE_BUILD.md` 或其他文檔 |
| `Dependencies` | 已完成 dependency task 的文檔連結；若 dependency 尚未完成，task 不應進入可開工狀態 |
| `設計` | 簡要設計、資料語意或 UI/流程草圖；大型設計可連到專門設計文檔 |
| `決策記錄` | 實作時遇到的決策、選項、最後決定與理由 |
| `成果` | 完成後列出主要檔案、行為變更、驗證結果與未來注意事項 |

### Next Sprint

Sprint 2

### Current Sprint

Sprint 1 目標：優先推進 I001 監聽狀態與 I002 BD 管理的 foundation。交付監聽狀態 taxonomy／UI 規劃，並定案 **獨立 BD Manager exe** IA 與 Profile build ownership，避免後續雙 app 返工。

並行方式：I001-01 是 I001-02 的前置；I002-01 與 I008-01 可並行，定案 BD Manager 不負責 profile 綁 BD、Overlay 對 build 只讀。

| ID | Item | Progress | Notes |
|----|------|----------|-------|
| I001-01 | Watcher 狀態與錯誤 taxonomy | Done | [Task doc](./sprints/Sprint%201/I001-01-watcher-status-taxonomy.md) |
| I001-02 | 設定頁監聽狀態顯示 | Done | [Task doc](./sprints/Sprint%201/I001-02-settings-watcher-status.md) |
| I002-01 | BD 管理資訊架構 | Done | [Task doc](./sprints/Sprint%201/I002-01-bd-management-ia.md) |
| I008-01 | Profile build 遷移語意 | Done | [Task doc](./sprints/Sprint%201/I008-01-profile-build-migration-semantics.md) |

### Previous Sprints

Sprint 0

| Sprint | Items | Outcome |
|--------|-------|---------|
| - | - | - |
