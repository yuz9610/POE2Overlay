# I001-01 Watcher 狀態與錯誤 taxonomy

> **文檔目的**：本文件是 Sprint 1 task I001-01 的歷史記錄，保存需求、scope、設計決策、驗收方式與完成成果。  
> **不負責**：最新 workflow 規則見 [PROJECT_WORKFLOW.md](../../PROJECT_WORKFLOW.md)；最新技術架構見 [ARCHITECTURE.md](../../ARCHITECTURE.md)。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 監聽狀態 |
| Sprint | Sprint 1 |
| Status | Done |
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

### Taxonomy

`watcher-status` event 保持表示 Rust watcher thread 的機械狀態；設定頁顯示用的狀態由前端依照 settings、watcher status、最近事件與錯誤推導。

| 狀態 | 意義 | UI label | UI severity | 建議行動 |
|------|------|----------|-------------|----------|
| `notConfigured` | 尚未設定 `Client.txt` 路徑 | 尚未設定 Client.txt | error | 使用自動偵測或手動選擇 Path of Exile 2 的 `Client.txt`。 |
| `pathInvalid` | 已設定路徑，但 watcher 啟動失敗、檔案不存在或不可讀 | Client.txt 路徑無效 | error | 確認路徑指向實際的 `Client.txt`，並確認檔案可讀。 |
| `stopped` | 有效設定存在，但 watcher 目前未啟動或已停止 | 監聽未啟動 | warning | 儲存設定以重新啟動監聽；若剛關閉 overlay，重新開啟即可。 |
| `retrying` | watcher 已啟動，但讀取 tail 時暫時失敗並正在重試 | 讀取中斷，正在重試 | warning | 確認遊戲或同步工具沒有鎖住檔案；通常可等待自動恢復。 |
| `running` | watcher 正在監聽，且已有區域或角色事件可顯示 | 監聽中 | ok | 無需操作。 |
| `waitingForEvent` | watcher 正在監聽，但本次 session 尚未讀到可顯示的區域或角色事件 | 監聽中，等待遊戲事件 | info | 切換區域、登入角色，或確認遊戲已開啟寫入日誌。 |

### 推導順序

設定頁應以第一個命中的條件作為顯示狀態：

1. `settings.clientTxtPath` 為空字串：`notConfigured`。
2. `settings.clientTxtPath` 非空，且最近一次 `startWatcher` 失敗：`pathInvalid`。
3. `watcherStatus.state === "retrying"`：`retrying`。
4. `watcherStatus.state === "stopped"`：`stopped`。
5. `watcherStatus.state === "running"` 且 watcher 啟動後已收到 session 事件：`running`。
6. `watcherStatus.state === "running"` 但 watcher 啟動後尚未收到 session 事件：`waitingForEvent`。

`pathInvalid` 不應直接使用全域 `error` 推導，因為 bootstrap 的 `try/catch` 也可能捕捉 settings、profile、build 或 catalog 載入錯誤。I001-02 應保存最近一次 `startWatcher` 的專屬錯誤，例如 `watcherStartError`。

`running` 與 `waitingForEvent` 的最近事件只計算 watcher 啟動後收到的 `area-changed` / `character-changed`。`loadCharacter()` 載入的持久化 profile 不能視為本次 session 事件，避免舊角色資料讓 UI 誤判 watcher 已讀到新日誌。

### 設定頁欄位

I001-02 設定頁至少需要以下資料：

| 欄位 | 來源 | 用途 |
|------|------|------|
| `clientTxtPath` | `settings.clientTxtPath` | 顯示目前設定路徑，判斷 `notConfigured`。 |
| Watcher 啟動錯誤 | `startWatcher` catch 結果，例如 `watcherStartError` | 判斷 `pathInvalid` 並顯示主要錯誤；不要直接使用全域 `error`。 |
| `watcherStatus.state` | `watcher-status` event | 判斷 `running`、`retrying`、`stopped`。 |
| `watcherStatus.message` | `watcher-status` event | 顯示 Rust 端讀取錯誤或簡短狀態。 |
| Session 區域事件 | watcher 啟動後收到的 `area-changed` | 顯示最後讀到的區域與時間，判斷本次 session 是否已有事件。 |
| Session 角色事件 | watcher 啟動後收到的 `character-changed` | 顯示最後角色等級與時間，補足沒有區域事件時的活動訊號。 |
| 最後 session 事件摘要 | 前端由 session 區域與 session 角色事件擇新產生 | 告訴使用者 overlay 本次啟動後最近讀到了什麼。 |

最近 session 事件時間只代表 overlay 本次啟動 watcher 後解析到的區域或角色事件，不代表遊戲目前是否仍在該區域，也不代表遊戲程序仍在執行。

### IPC 決策

本 task 不擴充 `watcher-status` payload。現有 payload：

```ts
interface WatcherStatus {
  state: "running" | "retrying" | "stopped";
  message: string;
}
```

足以描述 Rust watcher thread 自身狀態。`notConfigured`、`pathInvalid` 與 `waitingForEvent` 都需要結合 settings 或前端已持有的事件狀態，放在前端推導比擴充 Rust event 更清楚。

若 I001-02 實作時發現需要區分 `pathMissing` 與 `pathUnreadable`，再考慮新增前端錯誤分類或擴充 `start_watcher` error code；不在本 task 先改 IPC。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | 不擴充 `watcher-status` payload；設定頁使用前端 derived taxonomy。 | 現有 event 已能表示 watcher thread 狀態；路徑設定與 session 事件本來就在前端狀態中，合併推導可避免 Rust event 承載 UI-specific 狀態。 |
| 2026-05-21 | `pathInvalid` 只由 `clientTxtPath` 非空加 `startWatcher` 專屬失敗推導。 | Bootstrap 全域 `error` 可能來自 settings、profile、build 或 catalog 載入，不能一律視為 Client.txt 路徑錯誤。 |
| 2026-05-21 | `waitingForEvent` 只看 watcher 啟動後收到的 session 事件。 | `loadCharacter()` 可能回傳持久化 profile；舊角色資料不能證明本次 watcher 已讀到新日誌。 |

## 成果

- 最終 taxonomy 已定義為 `notConfigured`、`pathInvalid`、`stopped`、`retrying`、`running`、`waitingForEvent`，並補上 UI label、severity 與建議行動。
- 已確認現有 `watcher-status` event payload 維持 `running | retrying | stopped` + `message`，本 task 不需改 `src-tauri/src/lib.rs`、`src-tauri/src/watcher.rs`、`src/api/tauri.ts` 或 `src/types.ts`。
- 驗證現有事件覆蓋：`watcher-status` 覆蓋 watcher thread 狀態；watcher 啟動後收到的 `area-changed` / `character-changed` 可作為 session 事件；settings path 與 `startWatcher` 專屬錯誤可覆蓋無路徑與錯路徑。
- I001-02 實作時請建立設定頁用 derived view model，不要直接把 `watcherStatus.state` 當作完整使用者狀態。
