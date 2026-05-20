# I008-01 Profile build 遷移語意

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I008 Profile Build |
| Sprint | Sprint 1 |
| Status | Planned |
| Dependencies | 無 |

## 需求

目前 build selection 存在全局 `settings.buildFile`。多角色使用時，不同角色可能需要不同 BD；若 BD 管理 UI 先假設全局持久化，後續 Profile Build 會造成返工。因此本 task 先定義 profile build 的所有權與 migration 語意，支撐 I002-03a 和後續 I008 schema 工作。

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

- I002-03a 能明確知道 build selection 應寫入哪裡。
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
| - | - | - |

## 成果

完成後補：

- 選定的 ownership 模型。
- migration 規則。
- I008-02 需要實作的 schema 欄位。
- I002-03a / BD 管理 UI 需要遵守的持久化規則。
