# ad-hoc-005 Alt click foreground

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-005 遊戲前台無法 Alt 互動／拖拽 |
| Parent item | —（Sprint 5 ad-hoc，無 parent item） |
| Sprint | Sprint 5 |
| Status | Planned |
| Dependencies | 無 |

## 需求

玩家 feedback：PoE2 在**前台**（全螢幕或 focus 在遊戲）時，Overlay 的 Alt 點擊、Alt+Ctrl 拖拽無效；切出遊戲到桌面後恢復正常。

## Scope

- 調查並修復 `start_alt_click_gate`（`lib.rs`）、`GetAsyncKeyState(VK_MENU)`、`cursor_position`、全螢幕／Raw Input 等與 click-through 相關邏輯。
- 確保遊戲前台時：Alt 可與 Overlay 互動；Alt+Ctrl 拖拽仍可用（對齊既有 UX）。
- 頂欄 chrome（`TOP_CHROME_CLICK_HEIGHT`）在未按 Alt 時仍可點擊關閉／最小化。

Non-goals：

- 不改 Overlay 熱鍵註冊語意（I010-01）。
- 不引入需要讀遊戲記憶體或注入的方案。

## 驗證方式

- PoE2 前台：按住 Alt 可點擊 Overlay 卡片／控制項；Alt+Ctrl 可拖拽視窗。
- 未按 Alt：非頂欄區域 click-through；頂欄 ─／× 可點。
- 切換前台／後台多次後行為一致。
- Rust 變更時：`cd src-tauri; cargo clippy -- -D warnings`；`npm.cmd run build`。

## 成功標準

- 玩家回報的前台 Alt 互動失效問題在主流 Windows 全螢幕／邊框視窗下可重現並修復。

## 需要同步哪些文檔

- 必要時 `docs/ARCHITECTURE.md`（Alt click-through gate 行為）。
- 必要時 `docs/USER_GUIDE.md`（Alt 互動說明）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。

## Open questions

- Step 4 記錄 PoE2 顯示模式（全螢幕／邊框無框／視窗化）與是否獨顯。

## 決策記錄

（Step 4／5 填寫）

## 成果

（Step 4／5 填寫）
