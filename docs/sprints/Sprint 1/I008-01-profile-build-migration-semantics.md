# I008-01 Profile build 遷移語意

> **文檔目的**：本文件是 Sprint 1 task I008-01 的歷史記錄，保存 profile build ownership、migration 語意、邊界決策與驗收結果。  
> **不負責**：最新 profile/build 技術狀態以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 與程式碼為準；最新 workflow 規則見 [PROJECT_WORKFLOW.md](../../PROJECT_WORKFLOW.md)。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I008 Profile Build |
| Sprint | Sprint 1 |
| Status | Done |
| Dependencies | 無 |

## 需求

目前 build selection 存在全局 `settings.buildFile`。多角色使用時，不同角色可能需要不同 BD；若 BD 管理或 Overlay 設定先假設全局持久化，後續 Profile Build 會造成返工。因此本 task 先定義 profile build 的所有權與 migration 語意，支撐 I008-02 與後續 Profile UI 工作。

## Scope

本 task 要做：

- 決定 `settings.buildFile` 與 profile `buildFile` 的長期角色。
- 決定新角色預設 build 是繼承全局、空值，或其他規則。
- 決定舊 `settings.buildFile` 如何遷移到 active profile。
- 決定 `""` 的語意，例如不用 BD 或 fallback。
- 輸出 I008-02 需要的資料模型輸入。

本 task 不做：

- 不修改 profile JSON schema。
- 不修改 Rust / TS 型別。
- 不實作 build 自動切換。

## 驗證方式

- 列出至少以下場景並確認語意完整：已有 `settings.buildFile`、無 active profile、新角色第一次出現、手動切 profile、玩家選擇不用 BD、active profile build file 不存在。
- 對照現有 `settings.rs`、`profiles.rs`、`useOverlayData` 的資料流，確認後續實作路徑可行。
- 與 I002-01 收尾對齊，確保 BD 管理入口不會做錯持久化所有權。

## 成功標準

- I008-02 能明確知道 build selection UI 應寫入 `profile.buildFile`（設定頁 Profile 區，非 BD Manager）。
- I008-02 有清楚 schema 輸入與 migration 規則。
- 文件記錄舊設定、空值、新角色與缺失 build 的處理方式。

## 需要同步哪些文檔

- 本 task 完成時至少更新本 task 文檔的「決策記錄」與「成果」。
- 若決策同步到使用者或架構文件，更新 `docs/USER_GUIDE.md` 或 `docs/ARCHITECTURE.md`。
- 實際 schema 變更留給 I008-02。

## Dependencies

無。此 task 需要與同 sprint 的 [I002-01 BD 管理資訊架構](./I002-01-bd-management-ia.md) 在 sprint 收尾時對齊。

## 設計

候選方向：

1. `profile.buildFile` 作為唯一 active build 來源；`settings.buildFile` 僅保留 migration 或 default。
2. `profile.buildFile` 優先，空值 fallback 到 `settings.buildFile`。
3. `settings.buildFile` 改成新角色預設值，active profile 一旦建立後使用 profile 值。

需要明確定義：

- `""` 是否表示不用 BD。
- build file 不存在時是否清空、保留並顯示錯誤，或 fallback。
- migration 是否只跑一次，或每次 load 時推導。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | 採用 `profile.buildFile` 作為 build selection 的唯一長期歸屬；`settings.buildFile` 不再作為 active build 或 default build。 | 多角色時 build 是角色狀態，不是應用全局設定；允許 breaking change，可避免 I002 BD 管理或設定頁先寫錯持久化位置。 |
| 2026-05-21 | 舊 `settings.buildFile` 只在 active profile 的 `buildFile` 為空時遷移；若 active profile 已有非空 `buildFile`，舊 settings 值直接忽略。遷移或忽略後清除 `settings.buildFile`。 | active profile 已有選擇時不可被舊全局值覆寫；清除 settings 可避免之後再次觸發或被誤讀為 fallback/default。 |
| 2026-05-21 | 新角色第一次建立時 `buildFile` 預設為 `""`。 | 新角色不應默默繼承其他角色或舊全局 BD；玩家需明確選擇。 |
| 2026-05-21 | `""` 明確表示「不用 BD / 不讀取 build JSON」。 | 與目前 `load_build_info("") -> None`、`reload_area_hints("")` 只載入基礎區域提示的行為一致。 |
| 2026-05-21 | active profile 的 `buildFile` 不存在時，前端應彈出 warning，同時以無 BD 狀態顯示。 | 保留使用者原本選擇可協助修復檔名或補回檔案；顯示層不要阻塞區域提示與角色流程。 |
| 2026-05-21 | I002 BD Manager 為 **獨立 exe**，只讀寫 `data/build/*.json` 內容；不負責 profile 綁定、不提供「設為當前角色 BD」。 | 與 [I002-01](./I002-01-bd-management-ia.md) 定案一致；Overlay 對 build 只讀，選 BD 僅在 I008-02。 |

## 成果

### Ownership 模型

- `profile.buildFile` 是唯一 active build selection 來源。
- `settings.buildFile` 不再代表 active build，也不作為新角色 default。
- `""` 表示不用 BD，後端與前端都不讀取 `data/build/*.json`，area hints 只使用基礎 `areas.json` 與 collection 狀態。

### Migration 規則

- I008-02 實作時可接受 breaking change。
- Migration 觸發點應在 Rust 啟動路徑完成：`ProfilesStore::load` 或等價的 Rust app setup / migration function，在 profiles 載入且 active profile 決定後執行；前端 bootstrap 不負責遷移舊 `settings.buildFile`。
- 若 Rust 啟動 migration 時存在舊 `settings.buildFile` 且目前有 active profile：
  - active profile 的 `buildFile` 為 `""` 或缺欄位時，將舊 settings 值移到 active profile。
  - active profile 已有非空 `buildFile` 時，不覆寫 profile，舊 settings 值直接忽略。
- 遷移或忽略後，清除 `settings.buildFile`。
- 遷移後不應再以 `settings.buildFile` fallback 推導 active build。
- 若沒有 active profile，舊 `settings.buildFile` 不應建立隱性 default；等角色 profile 建立後仍預設 `buildFile: ""`。
- 新角色第一次由日誌建立 profile 時，`buildFile` 一律為 `""`。

### 手動切 Profile

- 手動切 profile 時，active build selection 跟著目標 profile 的 `buildFile` 切換。
- 目標 profile 的 `buildFile` 為 `""` 時，前端進入無 BD 狀態，不讀取 build JSON，area hints 使用基礎資料。
- 目標 profile 的 `buildFile` 非空且存在時，前端載入該 build，並以該 build 重載 area hints 與 build watcher active file。
- 目標 profile 的 `buildFile` 非空但檔案不存在時，套用 Missing Build 行為：warning + 無 BD 顯示 + 保留 profile 原值。
- 手動切 profile 不讀取或寫入 `settings.buildFile`。

### Missing Build 行為

- 若 active profile 的 `buildFile` 非空但 `data/build/<buildFile>` 不存在：
  - 前端顯示 warning 彈窗或等價的明確警告。
  - build summary / BD 卡片以「無 BD」狀態呈現。
  - `reload_area_hints` 應以 `""` 或等價無 build 語意載入，避免缺檔阻塞基礎區域提示。
  - profile 中原本的 `buildFile` 保留，不自動清空，方便玩家補回檔案或重新選擇。

### I008-02 Schema 輸入

- `data/profile/*.json` 新增 `buildFile: string`。
- Rust `CharacterProfile`、profile summary / state payload、TS profile 型別需要能承載 active profile 的 `buildFile`，以便前端知道目前應載入哪份 build。
- 建立新 profile 的路徑需寫入 `buildFile: ""`。
- 需要 migration path 處理舊 profile 檔缺少 `buildFile` 的情況，缺欄位等同 `""`。

### I002 / BD Manager 邊界

- **PoE2 BD Manager**（第二 exe）負責瀏覽、詳情、編輯 build 檔案；見 [I002-01](./I002-01-bd-management-ia.md)。
- BD Manager **不寫** `settings.buildFile`、`profile.buildFile`；**不提供** active build 選擇或切換。
- **PoE2 Area Overlay** 對 `data/build/*.json` **只讀**（依 `profile.buildFile` 載入卡片）。
- Profile 的 build 綁定與選擇流程僅在 **I008-02**（設定頁 Profile 區）。
