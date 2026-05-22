# I010-01 Overlay 熱鍵

> **文檔目的**：本文件是 Sprint 2 task I010-01 的歷史記錄，保存 Overlay 熱鍵模式、設定項、實作成果與驗收結果。  
> **不負責**：最新玩家操作以 [USER_GUIDE.md](../../USER_GUIDE.md) 為準；最新 IPC / 設定技術入口以 [ARCHITECTURE.md](../../ARCHITECTURE.md) 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I010 Overlay 熱鍵 |
| Sprint | Sprint 2 |
| Status | Done |
| Dependencies | 無 |

## 需求

I010 要讓玩家能用快捷鍵快速顯示、隱藏或恢復 overlay，降低遊戲中切換視窗或用滑鼠操作 overlay 的成本。

本 task 定案第一版熱鍵模式並實作快速顯示、隱藏或恢復 overlay；若採 global shortcut，包含必要 Tauri capability / Rust 註冊 / 設定項與文檔同步。

## Scope

本 task 要做：

- 在執行計劃中先定案 window-focused 或 global shortcut。
- 實作快速顯示、隱藏或恢復 overlay 的熱鍵行為。
- 若採 global shortcut，補齊 Tauri capability、Rust 註冊、設定項與衝突處理。
- 同步玩家文檔與必要架構文檔。

本 task 不做：

- 不建立完整快捷鍵管理器或多組自訂快捷鍵。
- 不實作 BD Manager 熱鍵。
- 不改變 overlay 現有 Alt / mouse passthrough 行為，除非與熱鍵互動必須明確處理。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | 採 **global shortcut**（Rust 註冊） | 遊戲有焦點時也需 toggle |
| 2026-05-21 | 預設熱鍵 **F6** | 左手單鍵；設定改由頂部 **⚙** 按鈕開啟 |
| 2026-05-21 | 衝突僅 **register 時檢測** | OS 無法掃描全系統占用 |
| 2026-05-21 | 熱鍵設定 **按鍵錄製 + 立即儲存** | 避免手動輸入與關閉設定才生效 |
| 2026-05-21 | 主界面 **熱鍵衝突橫幅** | 非設定頁也能得知熱鍵未生效 |

## 成果

### 主要改動

- Global shortcut（`tauri-plugin-global-shortcut`），預設 F6 toggle 顯示／隱藏。
- `overlay_hotkey.rs`：register/unregister、toggle、emit `overlay-hotkey-status-changed`。
- 設定：`OverlayHotkeySection`（修改錄製、重設 F6、啟用開關、立即儲存）。
- 主界面：`OverlayHotkeyConflictBanner`（register 失敗時提醒）。
- IPC：`get_overlay_hotkey_status`、`reapply_overlay_hotkey`；events：`overlay-hotkey-show`、`overlay-hotkey-status-changed`。
- 文檔：`USER_GUIDE.md`、`ARCHITECTURE.md`。

### 驗證結果

- `npm.cmd run check:encoding` / `check:format` / `build` — OK
- `cargo clippy -- -D warnings` — OK
- 手動驗收（2026-05-21）— **Accept**

### 後續注意事項

- PoE2 若綁定 F6，遊戲內可能無效但 register 仍成功；見 USER_GUIDE。
