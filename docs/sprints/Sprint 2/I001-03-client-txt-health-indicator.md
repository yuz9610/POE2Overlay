# I001-03 Client.txt 健康狀態指示器與診斷簡化

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 Client.txt 連線健康狀態 |
| Sprint | Sprint 2 |
| Status | In progress |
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
- 若只改 presentation 且不改 IPC，IPC 表不需更新。

## Dependencies

- [I001-01 Watcher 狀態與錯誤 taxonomy](../Sprint%201/I001-01-watcher-status-taxonomy.md) 已完成：已定義 watcher 狀態 taxonomy、UI label、severity 與建議行動。
- [I001-02 設定頁監聽狀態顯示](../Sprint%201/I001-02-settings-watcher-status.md) 已完成：設定頁第一版監聽狀態顯示與 `watcherStatusView` derived state。

## 實作要點

- 優先重用 `watcherStatusView.ts`，在 presentation layer 簡化，而不是新增平行 taxonomy。
- Indicator 應是日常狀態入口，不取代設定頁完整修復操作。
- 文案以玩家可行動原因為主。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| YYYY-MM-DD | ... | ... |

## 成果

完成後回填：

- 主要改動
- 驗證結果
- 後續注意事項
