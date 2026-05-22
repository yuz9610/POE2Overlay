# I032-02 Draft view and edit

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-02 Draft 檢視與編輯（`.drafts/`） |
| Parent item | I032 AI build 入庫工作流 |
| Sprint | Sprint 5 |
| Status | Planned |
| Dependencies | I032-01 |

## 需求

BD Manager 需能 **檢視與編輯** 存放於 `data/build/.drafts/` 的 draft build JSON，並與已發布 build 在 UI 上可區分（**Draft** 標籤）。

## Scope

- 約定並建立 `data/build/.drafts/` 目錄（gitignore 策略 Step 4 定案；目錄本身可 commit `.gitkeep` 若需要）。
- BD Manager build 列表（或等價入口）顯示 draft 項目，標示 **Draft**；可進入詳情。
- 詳情頁 **沿用 I002-04 結構化編輯** 能力編輯 draft；儲存寫回 `.drafts/` 內對應檔案。
- 與 published build 列表區分（分區、篩選或標籤——Step 4 定案其一）。

Non-goals：

- 不實作發布按鈕與移檔邏輯（I032-03）。
- 不改 Overlay 讀 build 路徑（Overlay 仍只讀 `data/build/*.json`）。
- 不做 raw JSON 全檔編輯器（維持 I002-04 表單路徑）。

## 驗證方式

- 手動或 AI 產出的 JSON 放入 `.drafts/` → BD Manager 可列出、開啟、編輯、儲存。
- Draft 項目顯示 Draft 標籤；published build 行為與 Sprint 4 一致。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust／IPC 變更時 clippy。

## 成功標準

- 維護者可在 BD Manager 內完成 draft 的檢視與修改，無需手改路徑或重命名到 `data/build/`。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（draft 路徑、BD Manager 列表／IPC）。
- `docs/USER_GUIDE.md`（draft 工作流）。
- 必要時 `docs/CREATE_BUILD.md`（與 I032-01 交叉引用）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- I032-01：prompt 與 `.drafts/` 語意已定。

## Open questions

- Draft 與 published 同列表分區 vs 獨立分頁（Step 4 定案）。

## 決策記錄

（Step 4／5 填寫）

## 成果

（Step 4／5 填寫）
