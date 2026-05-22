# I001-02 設定頁監聽狀態顯示

> **文檔目的**：本文件是 Sprint 1 task I001-02 的歷史記錄，保存需求、scope、設計決策、驗收方式與完成成果。  
> **不負責**：最新 workflow 規則見 [PROJECT_WORKFLOW.md](../../PROJECT_WORKFLOW.md)；最新技術架構見 [ARCHITECTURE.md](../../ARCHITECTURE.md)。

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 監聽狀態 |
| Sprint | Sprint 1 |
| Status | Done |
| Dependencies | I001-01 |

## 需求

使用者打開設定頁時，需要能直接判斷 `Client.txt` 是否設定正確、watcher 是否正在監聽、目前主要問題是什麼。這是 I001 第一個玩家可見交付，目標是降低「overlay 沒反應」時的困惑。

## Scope

本 task 要做：

- 在設定頁顯示 `Client.txt` 設定狀態與路徑有效性。
- 顯示 watcher 狀態、主要錯誤與簡短建議行動。
- 若 I001-01 定義最後事件欄位可用，顯示最後讀到的區域或角色事件摘要。
- 同步玩家使用說明。

本 task 不做：

- 不做分步排查 wizard。
- 不改首次啟動 onboarding。
- 不新增區域查詢或 BD 管理 UI。

## 驗證方式

- 手動或測試覆蓋以下狀態：未設定路徑、錯誤路徑、watcher stopped、watcher retrying、watcher running。
- 若最後事件顯示已實作，驗證 `area-changed` 與 `character-changed` 後 UI 更新。
- 跑 `npm.cmd run build`。
- 跑 `npm.cmd run check:encoding`。

## 成功標準

- 新用戶能從設定頁看出 overlay 沒反應的主要原因。
- I001-01 定義的狀態有清楚對應 UI。
- UI 文案不暗示能追蹤不可靠的遊戲狀態。
- `docs/USER_GUIDE.md` 已說明監聽狀態顯示。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：新增或更新設定頁監聽狀態說明。
- `docs/ARCHITECTURE.md`：若新增或修改 IPC event payload、前端狀態欄位或 watcher 狀態語意。

## Dependencies

- [I001-01 Watcher 狀態與錯誤 taxonomy](./I001-01-watcher-status-taxonomy.md)

## 設計

設定頁應使用 I001-01 的 taxonomy 作為單一來源。UI 可分為：

- 路徑狀態：未設定、有效、無效。
- Watcher 狀態：running、retrying、stopped 或推導狀態。
- 最近事件：最後區域、最後角色或尚未讀到事件。
- 建議行動：選擇 `Client.txt`、確認遊戲寫入日誌、等待切換區域等。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-21 | 設定頁狀態區塊依已儲存路徑推導；draft 路徑僅顯示「需儲存」提示。 | watcher 只會在儲存設定後重啟，避免未儲存 draft 造成狀態與實際行為不一致。 |
| 2026-05-21 | `watcherStartError` 獨立於 bootstrap 全域 `error`。 | 與 I001-01 一致，避免 profile/build 載入錯誤誤判為 Client.txt 路徑問題。 |
| 2026-05-21 | I001 後續改以「Client.txt 連線健康狀態」作為玩家可見語言。 | 已完成的 watcher taxonomy 仍保留為內部狀態基礎，但主 UI 與設定頁不應要求使用者理解 watcher、retrying、stopped 等技術概念。 |

## 重新評估

本 task 已完成並通過當時驗收：設定頁能依 I001-01 taxonomy 顯示 `Client.txt` 路徑、watcher 狀態、錯誤與本次啟動最近事件。後續產品方向調整後，I001 的玩家體驗目標變成：

- Overlay header 左上角提供紅／黃／綠 status indicator，讓使用者在主畫面一眼知道狀態。
- 綠色代表 `Client.txt` 正常且已讀到本次啟動後的遊戲事件。
- 黃色代表 `Client.txt` 路徑可用，但本次啟動後尚未讀到新事件，屬於 idle / waiting 狀態。
- 紅色代表需要使用者處理，例如尚未設定 `Client.txt`、路徑無效，或讀取狀態異常需要重新儲存設定／重啟 overlay。
- 紅色 indicator 點擊後開啟設定頁，設定頁顯示可行動原因與下一步。
- 玩家可見 UI 避免使用 watcher 術語；技術狀態與細節錯誤應保留在 log 或 Dev 面板。

這些變化的理由：

- 主畫面需要最小訊號，不應要求使用者打開設定頁才知道 overlay 是否健康。
- 正常狀態下，設定頁目前資訊過多，且「目前路徑」與上方 `Client.txt 路徑` input 重複。
- `監聽中`、`watcher stopped/retrying` 等語言偏工程內部，不是玩家要理解的問題分類。
- 最近事件與 timestamp 對排查有用，但不應在正常狀態下喧賓奪主。

對既有 I001-02 成果的處理：

- **不 rollback**：`watcherStartError`、`sessionAreaEvent`、`sessionCharacterEvent`、`watcherStatusView` 等狀態仍是後續紅／黃／綠 indicator 與設定頁診斷的基礎。
- **沿用內部推導**：I001-01 的 taxonomy 和 I001-02 的 derived view model 可繼續作為內部資料來源，但需要新增或調整玩家可見的 presentation layer。
- **調整 UI**：後續 task 應簡化 `WatcherStatusSection` 的正常狀態顯示，不再重複顯示已在 input 中出現的路徑，也不在一般模式下顯示冗長 disclaimer。
- **調整文案**：玩家可見文字應改成 `Client.txt` 設定／連線／讀取健康狀態，而不是 watcher 狀態。
- **文檔後續修正**：`docs/USER_GUIDE.md` 中目前描述的「Client.txt 監聽狀態」需要在 I001 文檔同步 task 中更新，改為說明 header indicator 與設定頁診斷。

因此，本 task 保持 `Done`，但其 UI 成果視為第一版實作。新的產品方向應由後續 task 承接，而不是修改 I001-01 或把 I001-02 標回未完成。

## 成果

- **UI**：`src/components/WatcherStatusSection.tsx`（設定頁監聽狀態區塊）、`src/components/SettingsPanel.tsx` 整合。
- **狀態推導**：`src/app/watcherStatusView.ts`（I001-01 taxonomy）；`src/app/useOverlayData.ts` 新增 `watcherStartError`、`sessionAreaEvent`、`sessionCharacterEvent`、`watcherStatusView`。
- **樣式**：`src/styles.css` — `.watcher-status` 系列 class。
- **文檔**：`docs/USER_GUIDE.md` § Client.txt 監聽狀態；`docs/ARCHITECTURE.md` 前端狀態表。
- **驗證**：`npm.cmd run build`、`npm.cmd run check:encoding` 通過。
- **手動驗證摘要**：未設定路徑 → `notConfigured`；錯誤路徑儲存後 → `pathInvalid` 並顯示 `startWatcher` 錯誤；有效路徑且 watcher running 無事件 → `waitingForEvent`；收到 `area-changed` / `character-changed` 後 → `running` 並更新「本次啟動最近事件」。
