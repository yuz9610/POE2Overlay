# I001-02 設定頁監聽狀態顯示

## Metadata

| 欄位 | 內容 |
|------|------|
| Parent item | I001 監聽狀態 |
| Sprint | Sprint 1 |
| Status | Planned |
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
| - | - | - |

## 成果

完成後補：

- UI 實作位置。
- 文檔同步位置。
- 驗證命令結果。
- 截圖或手動驗證摘要（若適用）。
