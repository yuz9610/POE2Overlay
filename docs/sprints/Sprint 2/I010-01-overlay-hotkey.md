# I010-01 Overlay 熱鍵

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I010 Overlay 熱鍵 |
| Sprint | Sprint 2 |
| Status | In progress |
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

可能涉及的檔案：`src-tauri/src/lib.rs`、`src-tauri/capabilities/*`、`src/App.tsx`、`src/components/SettingsPanel.tsx`、`src/types.ts`、`src/api/tauri.ts`、`docs/USER_GUIDE.md`、`docs/ARCHITECTURE.md`。

## 驗證方式

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- 若改 Rust / Tauri：`cargo check --manifest-path src-tauri/Cargo.toml`
- 手動驗證熱鍵顯示、隱藏或恢復 overlay。

## 成功標準

- 熱鍵可以快速顯示、隱藏或恢復 overlay。
- 第一版熱鍵模式與限制在 task doc 中有決策記錄。
- 若有設定項，設定可持久化並在重啟後生效。
- 玩家文檔說明熱鍵行為與限制。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`
- 必要時 `docs/ARCHITECTURE.md`
- 本 task doc
- `BUILD_JSON.md` 不需要同步，因為本 task 不改 BD schema。

## Dependencies

無。

## 實作要點

- 若採 window-focused shortcut，scope 較小但只在 overlay focus 時有效，需在文檔中寫清楚限制。
- 若採 global shortcut，需確認 Tauri 2 plugin / capability / permission 設定與 Windows 行為。
- 避免把本 task 擴成完整快捷鍵系統。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| YYYY-MM-DD | ... | ... |

## 成果

完成後回填：

- 主要改動
- 驗證結果
- 後續注意事項
