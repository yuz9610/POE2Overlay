# I032-03 Publish gate

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-03 發布 gate（draft → published） |
| Parent item | I032 AI build 入庫工作流 |
| Sprint | Sprint 5 |
| Status | Planned |
| Dependencies | I032-02 |

## 需求

在 BD Manager 編輯 draft 並確認無誤後，使用者點擊 **發布**：通過 schema 校驗，依現有 build schema 寫入 `data/build/<檔名>.json`，UI 狀態由 **Draft** 變 **Published**，build 列表立即可見（與手動新建 build 相同，對齊 BRAINSTORM I032 發布語意）。

## Scope

- BD Manager 詳情（或等價）提供 **發布** 按鈕；僅 draft 可見。
- 發布前執行 `check:build-schema` 或等價 Rust／TS 校驗；失敗時阻擋並顯示錯誤。
- 成功：寫入 `data/build/<檔名>.json`（UTF-8 無 BOM、LF）；自 `.drafts/` 移除 draft 或標記已發布（Step 4 定案）；刷新列表；項目顯示 **Published**。
- 檔名衝突時行為 Step 4 定案（覆寫確認 vs 阻擋）。
- 觸發既有 `build-files-changed`／Overlay 管線（若 profile 已綁定該檔）。

Non-goals：

- 不在 Overlay 內發布。
- 不實作自動從 AI 一鍵入庫（仍為外部 AI + 檔案放置）。
- 不修改 build schema 本身。

## 驗證方式

- draft → 編輯 → 發布 → `data/build/` 出現合法 JSON；BD Manager 列表可見；draft 入口不再顯示該項（或標記已發布，依 Step 4 決策）。
- 校驗失敗時不寫入 `data/build/`。
- `npm.cmd run check:encoding`、`npm.cmd run build`；`npm run check:build-schema` 對新檔通過。

## 成功標準

- I032 端到端閉環：prompt → draft JSON → BD Manager 編輯 → 發布 → published build 可用。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（發布 IPC／檔案移動）。
- `docs/USER_GUIDE.md`（發布步驟）。
- `docs/CREATE_BUILD.md`（發布與 draft 路徑）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- I032-02：draft 列表與編輯就緒。

## Open questions

- 發布後 `.drafts/` 檔案：刪除 vs 保留並標記（Step 4 定案）。
- 檔名衝突：覆寫確認 vs 阻擋（Step 4 定案）。

## 決策記錄

（Step 4／5 填寫）

## 成果

（Step 4／5 填寫）
