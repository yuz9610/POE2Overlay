# I009-01 Compact area hint

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I009-01 浮球換區 hint |
| Parent item | I009 浮球 Hint |
| Sprint | Sprint 3 |
| Status | Done |
| Dependencies | 無 |

## 需求

Overlay 最小化為浮球時，收到 `area-changed` 後短暫彈出當前地圖 hint，讓玩家不用展開完整 overlay 也能看到換區提示。完整 overlay 展開時仍以現有區域卡為主，不重複顯示 toast。

## Scope

- 定義設定語意：enabled、duration、無 hint 時是否對齊 `showWhenNoHint`；角色已指定 BD 時自動包含 BD `extraHints`（無獨立開關）。
- 新增必要 settings schema / UI。
- `isCompact` 時收到 `area-changed` 彈出短暫 hint。
- 完整 overlay 展開時抑制 toast。
- 浮球模式支援 **Alt+Ctrl+拖曳** 移動、**Alt+點擊** 還原；重啟後恢復球模式與位置。
- 依浮球在螢幕上的位置決定 hint 弹出方向；hint 視窗與內容尺寸自適應。

Non-goals：

- 不新增常駐精簡 overlay UI。
- 不改動區域資料 schema。
- 不實作 onboarding wizard；I026-01 只可提到浮球入口。

## 驗證方式

- 浮球模式下切換區域會依設定顯示 hint 並自動消失。
- 完整 overlay 展開時切換區域不重複顯示 toast。
- 設定 enabled / duration 生效且持久化。
- 角色已指定 BD 且有 `extraHints` 時，浮球 hint 一併顯示 BD 額外提示。
- 浮球 **Alt+點擊** 還原、**Alt+Ctrl+拖曳** 移動；重啟後仍為球模式且位置保留。
- 浮球貼螢幕邊緣時 hint 向內側弹出；短／長 hint 自適應尺寸。
- 執行 `npm.cmd run check:encoding`、`npm.cmd run build`；Rust 變更補跑 `cargo clippy -- -D warnings`。

## 成功標準

- 最小化浮球狀態仍能提供換區提示。
- toast 不干擾完整 overlay 的既有區域卡。
- 設定項清楚、可恢復、文檔同步。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：浮球換區 hint 的開關、時長與顯示行為。
- `docs/ARCHITECTURE.md`：settings 欄位、compact session IPC、前端狀態。
- `docs/SPRINTS.md` 與本 task doc：狀態與成果。

## Dependencies

無硬依賴。

## 實作要點

- 復用現有 `area-changed` event 與 `isCompact` 狀態。
- Dev 模式下 Overlay 診斷 log（`overlayDevLog`）記錄浮球／還原／hint 分支。

## 決策記錄

- Sprint planning 確認本 task 取代 rejected 的常駐精簡 UI 方向，只做換區短暫提示。
- Step 4：新增 `compactAreaHintEnabled`（預設開）、`compactAreaHintDurationMs`（預設 4000ms）；無 hint 對齊 `showWhenNoHint`。
- 驗收前調整：移除「浮球提示包含 BD 額外提示」開關；角色已指定 BD 時一律顯示可用 `extraHints`。
- UX：浮球 **Alt+點擊** 還原、**Alt+Ctrl+拖曳** 移動；四象限 placement；toast 量測自適應；`compactMode` / `compactBallState` 重啟持久化；Dev 面板併入卡片棧智能縮放。

## Execution plan

1. 擴充 settings schema 與預設值（Rust / TS）。
2. 設定頁：浮球換區 hint 開關與時長。
3. `App.tsx` compact mode toast；完整 overlay 抑制。
4. `floatingHintLayout`、toast 量測、Alt 互動、compact session IPC。
5. 同步 `USER_GUIDE.md`、`ARCHITECTURE.md`。
6. 驗證 build / clippy / encoding。

## 成果

Step 5 Accept（人類驗收確認）。

- 浮球換區短暫 hint：`compactAreaHintEnabled`、`compactAreaHintDurationMs`；完整 overlay 展開時抑制 toast。
- 角色已指定 BD 時自動包含 BD `extraHints`；無 hint 行為對齊 `showWhenNoHint`。
- 四向 placement、toast 自適應尺寸；hint 期間暫時擴大視窗，消失後回到 52px 浮球。
- **Alt+點擊** 還原 overlay、**Alt+Ctrl+拖曳** 移動；最小化錨點對齊最小化按鈕。
- `save_compact_session` / `clear_compact_session`：退出後重啟仍為球模式且位置保留。
- Dev 面板併入 `CardStack` 智能縮放；Dev 模式下 Overlay 診斷 log 可 tail 浮球／還原事件。
- 已同步 `USER_GUIDE.md`、`ARCHITECTURE.md`。

## 驗證

- `npm.cmd run check:encoding`：通過。
- `npm.cmd run build`：通過。
- `cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings`：通過。
- 人類手動驗收：浮球 hint、Alt 互動、BD extra hint、Dev 面板、重啟球模式 — **Accept**。
