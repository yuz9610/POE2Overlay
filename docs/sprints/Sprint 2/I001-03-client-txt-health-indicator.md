# I001-03 Client.txt 健康狀態指示器與診斷簡化

> **文檔目的**：本文件是 Sprint 2 task I001-03 的歷史記錄，保存 Client.txt 健康狀態 indicator 的需求、scope、決策、實作成果與驗收結果。  
> **不負責**：玩家最新使用說明以 [USER_GUIDE.md](../../USER_GUIDE.md) 為準；最新技術架構見 [ARCHITECTURE.md](../../ARCHITECTURE.md)。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 Client.txt 連線健康狀態 |
| Sprint | Sprint 2 |
| Status | Done |
| Dependencies | I001-01, I001-02 |

## 需求

I001 要讓使用者在首次啟動與日常使用時，一眼知道 `Client.txt` 是否正常；有問題時只呈現可行動原因，技術性的 watcher 狀態留給 log / Dev。

本 task 把 Sprint 1 的 watcher taxonomy 與設定頁第一版狀態整合成更日常可用的健康狀態：Overlay header 紅／黃／綠 indicator，點擊有問題狀態時進入設定頁診斷；設定頁簡化正常狀態與最近事件顯示。

## Scope

本 task 要做：

- 在 Overlay header 加入紅／黃／綠 Client.txt 健康狀態 indicator。
- indicator 有問題時可導向或開啟設定頁診斷。
- 設定頁正常狀態極簡化；有問題時只顯示使用者可行動原因。
- 降噪最近事件顯示，避免日常狀態被技術細節淹沒。
- 同步玩家文檔與必要架構文檔。

本 task 不做：

- 不 rollback I001-02 的 derived state。
- 不修改 watcher event payload，除非執行時發現現有 payload 無法支援已定 scope。
- 不實作首次啟動 wizard。

可能涉及的檔案：`src/App.tsx`、`src/app/watcherStatusView.ts`、`src/components/SettingsPanel.tsx`、必要時新增小型元件、`docs/USER_GUIDE.md`、`docs/ARCHITECTURE.md`。

## 驗證方式

- `npm.cmd run check:encoding`
- `npm.cmd run check:format`
- `npm.cmd run build`
- 手動驗證未設定、錯路徑、running / waiting 狀態與 indicator 點擊行為。

## 成功標準

- Header 能以紅／黃／綠呈現 Client.txt 健康狀態。
- 未設定、路徑無效、需重啟／重新儲存、正常等待遊戲事件等狀態有可理解文案。
- 有問題時點擊 indicator 可進入設定頁相關診斷。
- 設定頁正常狀態不再顯示過多技術細節。
- 最近事件顯示降噪且不影響 Dev / log 的排查能力。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`
- 必要時 `docs/ARCHITECTURE.md`
- 本 task doc
- `docs/ARCHITECTURE.md` IPC 表（新增 `client-txt-activity` 事件）。

## Dependencies

- [I001-01 Watcher 狀態與錯誤 taxonomy](../Sprint%201/I001-01-watcher-status-taxonomy.md) 已完成：已定義 watcher 狀態 taxonomy、UI label、severity 與建議行動。
- [I001-02 設定頁監聽狀態顯示](../Sprint%201/I001-02-settings-watcher-status.md) 已完成：設定頁第一版監聽狀態顯示與 `watcherStatusView` derived state。

## Execution plan

1. 在 `watcherStatusView.ts` 新增 `deriveClientTxtHealth`，由既有 `WatcherStatusViewModel` 映射為 `healthy` / `idle` / `problem` 與玩家文案；不修改內部 taxonomy 推導。
2. `useOverlayData` export `clientTxtHealth`。
3. 新增 `ClientTxtHealthIndicator`，置於 `overflow-menu-bar` 左側；紅燈可點擊開設定。
4. 簡化 `WatcherStatusSection`：healthy 極簡、idle 簡短、problem 顯示可行動原因；移除路徑重複、footnote、timestamp。
5. 更新 `styles.css`、`USER_GUIDE.md`、`ARCHITECTURE.md`。
6. 跑 check:encoding、check:format、build。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | 紅／黃／綠映射：`running`→綠、`waitingForEvent`→黃、其餘→紅 | 與 I001-02 重新評估一致 |
| 2026-05-21 | 僅紅燈可點擊開設定 | task scope：有問題時才需診斷入口 |
| 2026-05-21 | 黃／綠 tooltip 含 label + 建議，不可點 | 日常狀態不需打開設定 |
| 2026-05-21 | problem 文案保留 stopped / retrying 區分 | 對應不同建議行動 |
| 2026-05-21 | idle 只顯示「尚未讀到…」，無 timestamp | 降噪最近事件 |
| 2026-05-21 | `stopped` 但有 session 事件時推導為 `running` | 修正 watcher-status 事件在 listener 註冊前遺失導致紅燈誤判 |
| 2026-05-21 | `startWatcher` 成功後前端同步設為 `running` | 與 Rust emit 互補，避免初始 `stopped` 卡住 |
| 2026-05-21 | 黃／綠依 **60s 內新 tailed 日誌行**（`client-txt-activity`），非區域／角色事件時間 | 符合「任何新 log」語意；冷啟動舊事件不得單獨維持綠燈 |
| 2026-05-21 | 僅 `clientLogFreshness === "fresh"` 顯示綠燈 | 修正冷啟動有 session 事件但無新 tail 行時誤綠 |

## 成果

### 主要改動

- **`src/app/watcherStatusView.ts`**：`deriveClientTxtHealth()`、`CLIENT_TXT_LOG_STALE_MS`（60s）、`clientLogFreshness`。
- **`src/app/useOverlayData.ts`**：`clientTxtHealth`、`lastClientLogAtMs`、`onClientTxtActivity`、健康時鐘 tick。
- **`src-tauri/src/watcher.rs`**、**`client_log.rs`**：每行新 tail emit `client-txt-activity`。
- **`src/api/tauri.ts`**、**`src/types.ts`**：`ClientTxtActivity`、`onClientTxtActivity`。
- **`src/components/ClientTxtHealthIndicator.tsx`**（新）：header 狀態燈；紅燈 button 開設定。
- **`src/App.tsx`**：`overflow-menu-bar__leading` 整合 indicator；`SettingsPanel` 傳入 `clientTxtHealth`。
- **`src/components/WatcherStatusSection.tsx`**：依 health level 三態簡化診斷 UI。
- **`src/components/SettingsPanel.tsx`**：傳遞 `clientTxtHealth`。
- **`src/styles.css`**：`.client-txt-health*`、`.overflow-menu-bar__leading`、`.watcher-status--healthy/idle/problem`。
- **`docs/USER_GUIDE.md`**：頂部狀態燈、連線狀態說明。
- **`docs/ARCHITECTURE.md`**：前端狀態表更新。

### 驗證結果

- `npm.cmd run check:encoding` — 通過（183 files）
- `npm.cmd run check:format` — 通過
- `npm.cmd run build` — 通過
- 手動驗證 — **2026-05-21 驗收通過**（人類 confirm）：紅／黃／綠、紅燈開設定、60s 無新 log 變黃、有新 log 回綠。

## 驗收（Step 5）

| 項目 | 結果 |
|------|------|
| 決策 | **Accept**（人類 confirm 驗收成功） |
| 日期 | 2026-05-21 |
| 備註 | 驗收過程修正「冷啟動有區域事件仍綠燈」；黃燈改為依任意新 tailed 日誌行 + 60s 過期 |

### 後續注意事項

- I026-01 首次啟動 wizard 可重用 `clientTxtHealth` 與設定頁診斷區塊。
