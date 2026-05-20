# I001-01 Watcher 狀態與錯誤 taxonomy

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 監聽狀態 |
| Sprint | Sprint 1 |
| Status | Planned |
| Dependencies | 無 |

## 需求

首次啟動與日常使用時，使用者需要知道 overlay 是否真的在讀 `Client.txt`。目前「沒反應」可能代表路徑沒設、路徑錯、watcher 停止、watcher retrying、遊戲未寫日誌或只是尚未進入新區域。此 task 先定義狀態與錯誤語意，讓後續 UI 不需要自行猜測。

## Scope

本 task 要做：

- 定義 watcher 狀態分類與對應使用者可讀文案。
- 定義設定頁需要顯示的資料欄位，例如路徑狀態、watcher state、最後事件摘要與最後讀取時間。
- 決定現有 `watcher-status` event payload 是否足夠；若不足，定義需要擴充的 IPC payload。

本 task 不做：

- 不實作設定頁 UI。
- 不做完整排查 wizard。
- 不改 onboarding flow。

## 驗證方式

- 對照現有 `watcher-status`、`area-changed`、`character-changed` event，確認 taxonomy 能覆蓋無路徑、錯路徑、running、retrying、stopped、無近期事件。
- 若需改 IPC payload，確認 `src-tauri/src/lib.rs` / watcher 發送方與 `src/api/tauri.ts` / `src/types.ts` 有明確更新方案。
- Review taxonomy 文案，確保使用者能分辨「設定問題」與「等待遊戲事件」。

## 成功標準

- I001-02 可以直接依此 taxonomy 實作設定頁狀態顯示。
- 每個 watcher 狀態都有明確的 UI label、severity 與建議行動。
- 若需要 IPC 或型別變更，已記錄需要同步的檔案與文檔。

## 需要同步哪些文檔

- 若 `watcher-status` payload 或語意改變：同步 `docs/ARCHITECTURE.md` IPC Events 表。
- 若只定義 UI 文案與狀態分類，完成本 task 文檔即可；玩家文檔留給 I001-02。

## Dependencies

無。

## 設計

狀態至少應覆蓋：

| 狀態 | 意義 | UI severity |
|------|------|-------------|
| `notConfigured` | 尚未設定 `Client.txt` | error |
| `pathInvalid` | 已設定但檔案不存在或不可讀 | error |
| `stopped` | watcher 未啟動或已停止 | warning |
| `retrying` | watcher 正在重試讀取 | warning |
| `running` | watcher 正在監聽 | ok |
| `waitingForEvent` | watcher 正常，但尚未讀到新區域或角色事件 | info |

若現有 Rust payload 只支援 `running` / `retrying` / `stopped`，可以在前端由 settings path 與最後事件時間推導補充狀態；若推導不足，再擴 IPC。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| - | - | - |

## 成果

完成後補：

- 最終 taxonomy。
- 需要修改或已修改的檔案。
- 驗證結果。
- 後續 I001-02 需要注意的事項。
