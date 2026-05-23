# I032-02 Draft view and edit

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-02 Draft 檢視與編輯（`.drafts/`） |
| Parent item | I032 AI build 入庫工作流 |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | I032-01 |

## 需求

使用者從外部 AI 取得 JSON 後，在 **PoE2 BD Manager** 點 **Import** 選檔入庫；Manager 辨識 `schemaVersion`、校驗結構，通過後以 **Draft** 存入 `.drafts/` 並可檢視／編輯。與已發布 build 在 UI 上可區分。

**使用者不應** 手動複製到 `data/build/.drafts/` 或執行 `npm run check:build-draft-schema`。

## Scope

- BD Manager 列表（或工具列）提供 **Import**：系統檔案選擇器選取 `.json`。
- 讀取 JSON → 辨識 `schemaVersion`：
  - `"draft-1"`：**執行 draft 結構校驗**（對齊 [BUILD_JSON_DRAFT.md](../../BUILD_JSON_DRAFT.md)）；通過則寫入 `data/build/.drafts/<id>.json`（UTF-8 無 BOM、LF）；失敗阻擋並顯示錯誤。
  - `2` 或 `3`：**略過 schema 校驗**（Sprint 5）；僅要求合法 JSON 與可解析的 `id`／檔名，直接寫入 `data/build/<id>.json` 並出現在 **Published** 列表。
  - 無法辨識版本或 JSON 非法：阻擋，不寫入。
- 列表顯示 draft 項目，標示 **Draft**；可進入詳情。
- 詳情頁編輯 draft；儲存寫回 `.drafts/`（draft-1 元資料 + 階段 skillLinks 文本編輯）。
- 與 published build 同列表、Draft 在上。

Non-goals：

- 不實作發布按鈕與移檔邏輯（I032-03）。
- 不改 Overlay 讀 build 路徑（Overlay 仍只讀 `data/build/*.json`）。
- 不做 raw JSON 全檔編輯器（維持結構化表單路徑）。

## 驗證方式

- AI 產出 JSON 存任意路徑 → BD Manager Import → 通過後出現在 Draft 列表；失敗顯示錯誤、磁碟無新檔。
- Draft 可開啟、編輯、儲存；published build 行為與 Sprint 4 一致。
- `npm.cmd run check:encoding`、`npm.cmd run build`；Rust／IPC 變更時 clippy。

## 成功標準

- 使用者全程在 BD Manager 完成 **Import → 校驗 → 編輯**，無需 npm 或手動改路徑。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`（Import IPC、draft 路徑、BD Manager 列表）。
- `docs/USER_GUIDE.md`（Import 與 draft 工作流）。
- `docs/CREATE_BUILD.md`（與 I032-01 一致）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- I032-01：draft-1 schema 與三語 prompt 已定。

## Open questions

- Import 覆寫同名檔：目前直接覆寫（無 confirm）。

## 決策記錄

- **2026-05-22**：使用者入庫路徑 = BD Manager **Import**（非 npm、非手動 `.drafts/`）。
- **2026-05-22**：Import 校驗 **僅 draft-1**；`schemaVersion` `2`／`3` 暫不校驗，合法 JSON 即寫入 `data/build/`（Published 列表）。
- **2026-05-22 Step 4**：同列表、Draft 列在前；初版用 hidden `<input type="file">`。
- **2026-05-23 Step 4**：改為 Rust `rfd` 原生檔案選擇器（`pick_and_import_build_json`）；draft import 寫入 `.drafts/` 後刪除來源檔（move）；AI JSON 匯入前 `normalize_draft_document`。
- **2026-05-23 Accept**：`logs/bd_manager.log` 見 `import moved` → 冷啟動 `drafts:5`；`save_build_draft` OK；`check:encoding`、`build`、`clippy` 通過。

## 成果

- `src-tauri/src/build_draft.rs`：`validate_draft_document`、`normalize_draft_document`、`import_build_json`、`pick_and_import_build_json`、`list/load/save_build_draft`
- `src-tauri/src/paths.rs`：`.drafts/` 路徑、`ensure_build_drafts_dir`
- IPC（BD Manager）：`list_build_drafts`、`load_build_draft`、`save_build_draft`、`import_build_json`、`pick_and_import_build_json`
- `src-bd-manager/`：Import（原生選檔）、`BuildDraftDetailView`／表單、列表 Draft／Published 標籤
- `src/types.ts`、`src/api/tauri.ts`：draft 型別與 API（含 `ImportBuildResult.savedPath`）
- `docs/ARCHITECTURE.md` IPC 表、`docs/USER_GUIDE.md`
