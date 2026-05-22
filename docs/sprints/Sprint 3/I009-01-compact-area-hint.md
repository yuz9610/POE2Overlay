# I009-01 Compact area hint

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I009-01 浮球換區 hint |
| Parent item | I009 浮球 Hint |
| Sprint | Sprint 3 |
| Status | Planned |
| Dependencies | 無 |

## 需求

Overlay 最小化為浮球時，收到 `area-changed` 後短暫彈出當前地圖 hint，讓玩家不用展開完整 overlay 也能看到換區提示。完整 overlay 展開時仍以現有區域卡為主，不重複顯示 toast。

## Scope

- 定義設定語意：enabled、duration、是否包含 BD `extraHints`、無 hint 時是否對齊 `showWhenNoHint`。
- 新增必要 settings schema / UI。
- `isCompact` 時收到 `area-changed` 彈出短暫 hint。
- 完整 overlay 展開時抑制 toast。
- 處理無 hint 或 no-hint 設定下的顯示行為。

Non-goals：

- 不新增常駐精簡 overlay UI。
- 不改動區域資料 schema。
- 不實作 onboarding wizard；I026-01 只可提到浮球入口。

## 驗證方式

- 浮球模式下切換區域會依設定顯示 hint 並自動消失。
- 完整 overlay 展開時切換區域不重複顯示 toast。
- 設定 enabled / duration 生效且持久化。
- 無 hint、BD extraHints 與 `showWhenNoHint` 的行為符合 task 執行時定案。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`；若改 Rust settings 或 IPC，補跑 `cargo clippy -- -D warnings`。

## 成功標準

- 最小化浮球狀態仍能提供換區提示。
- toast 不干擾完整 overlay 的既有區域卡。
- 設定項清楚、可恢復、文檔同步。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：浮球換區 hint 的開關、時長與顯示行為。
- `docs/ARCHITECTURE.md`：若新增 settings 欄位、前端狀態或事件消費說明。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

無硬依賴。

## 實作要點

- 優先復用現有 `area-changed` event 與 `isCompact` 狀態。
- 設定 UI 應放在現有設定語意附近，避免新增獨立產品入口。
- 開發期 diagnostic log 可標出 toast 顯示/抑制原因，方便驗收。

## 決策記錄

- Sprint planning 確認本 task 取代 rejected 的常駐精簡 UI 方向，只做換區短暫提示。

## 成果

待 Step 4 execution 回填。
