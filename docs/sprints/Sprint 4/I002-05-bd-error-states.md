# I002-05 BD load and save error states

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I002-05 BD 載入與儲存錯誤狀態 |
| Parent item | I002 BD 管理 |
| Sprint | Sprint 4 |
| Status | Done |
| Dependencies | I002-04 |

## 需求

BD Manager 在列表、詳情、儲存各階段，對 **空目錄、JSON 解析失敗、IPC 失敗、寫檔失敗、外部改檔** 等情境提供一致、可理解的錯誤與恢復 UX，落實 I002-01 定義的 build 狀態 taxonomy。

## Scope

- 落實 I002-01 § Build 狀態 taxonomy：`noBuildsInData`、`listItemLoadFailed`、`detailLoadFailed`、`saveFailed`、`diskUpdated`（及進行中狀態）。
- 列表：單檔載入失敗仍顯示列 + 錯誤標記；可選進詳情看 parse 訊息。
- 詳情：載入失敗時不空白；顯示可行動原因。
- 儲存：驗證失敗／寫檔失敗明確提示；不 silently 丟失編輯（至少保留表單 state 或提示重試）。
- 外部改檔：訂閱 `build-files-changed`（或等價）時提示「磁碟已更新」，避免覆蓋未儲存編輯（衝突策略 Step 4 定最小版：warn + 重新載入選項）。
- 與 Overlay profile `fileMissing` **分離**（屬 Overlay I008，不在 BD Manager 主流程）。

Non-goals：

- 不新增 save IPC（I002-04 負責）。
- 不實作自動 merge 外部 JSON diff。
- 不處理 Overlay 端 build 警告 UI（除非 ARCHITECTURE 已有共用元件且改動極小）。

## 驗證方式

- 空 `data/build/`（僅 onboarding sample 被 filter 後）→ 空狀態文案。
- 故意損壞一份 JSON → 列表／詳情錯誤可理解。
- 儲存到唯讀路徑或 mock 失敗 → `saveFailed`。
- 外部修改已開啟檔案 → `diskUpdated` 提示行為符合 Step 4 決策。
- `npm.cmd run check:encoding`、`npm.cmd run build`。

## 成功標準

- I002 parent item 所需 **錯誤／邊界 UX** 可驗收完成。
- 與 I002-04 編輯流程無矛盾。

## 需要同步哪些文檔

- `docs/USER_GUIDE.md`：BD Manager 錯誤狀態簡述（若玩家可見）。
- `docs/ARCHITECTURE.md`：若新增事件訂閱或狀態說明。
- 本 task doc、`SPRINTS.md`。

## Dependencies

- I002-04：需已有 save/load 詳情路徑。

## 實作要點

- 擴充 `src-bd-manager/useBuildList.ts`、詳情 state；對齊 I002-01 taxonomy 表。
- 可复用 I002-03 的 per-file error；補詳情／儲存／外部改檔。

## 決策記錄

- Sprint 4 planning：排在 I002-04 之後同 sprint 收尾 I002。

## 成果

- **Rust**：`run_bd_manager` setup 啟動 `BuildWatcher`（空 active file），emit `build-files-changed` 供 BD Manager 前端訂閱。
- **`buildStateLabels.ts`**：I002-01 taxonomy UI 文案集中定義。
- **`useBuildList.ts`**：訂閱 `build-files-changed` 自動 reload；導出 `isEmpty`。
- **`useBuildEditor.ts`**：`diskUpdated`、`reloadFromDisk`、`dismissDiskUpdated`；外部改檔偵測（有未存 warn、無未存自動同步）；自存 debounce 抑制誤報。
- **`BuildDetailView.tsx`**：載入失敗專用面板；磁碟已更新 banner；儲存失敗重試。
- **`BuildListView.tsx`** / **`styles.css`**：空目錄與錯誤 badge 對齊 taxonomy。
- **文檔**：`ARCHITECTURE.md`、`USER_GUIDE.md`。
- **驗證**：`npm.cmd run check:encoding`、`npm.cmd run build`、`cargo clippy -- -D warnings`。
