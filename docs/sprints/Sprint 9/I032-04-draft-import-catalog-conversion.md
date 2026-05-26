# I032-04 draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion

> **文檔目的**：本文件定義 Sprint 9 中 BD Manager 匯入 AI 生成 draft-1 JSON 後，嘗試依 catalog 轉成 Build JSON 1.0、標記無法自動處理項並保存的 workflow。  
> **不負責**：不重寫 AI prompt pack（I032-01）；不做 draft→published 舊 gate（I032-03 保持 Deferred）；不引入雲端服務。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-04 draft-1 AI JSON import + catalog-assisted Build JSON 1.0 conversion |
| Parent item | I032 |
| Sprint | Sprint 9 |
| Status | Planned |
| Dependencies | I032-01、I032-02、I030-09 |

## 需求

BD Manager 需要支援 import draft-1 的 AI 生成 JSON。Import 後系統嘗試用 catalog 對 skill、item base、modifier、area 等內容做解析，生成符合 Build JSON 1.0 規範的 build draft；無法自動處理的點要標記出來，讓使用者手動修改，最後保存為 1.0 schema 版本。

## Scope

- 定義 draft-1 import 後的 conversion pipeline：parse → validate draft-1 → catalog match → produce Build JSON 1.0 candidate → unresolved markers。
- 匹配 catalog refs：至少包含 gems / skills、item bases、modifiers、areas；失敗時保留原文與可手動選擇欄位。
- BD Manager UI 顯示 conversion result：已匹配、低信心、未匹配、schema 缺欄位。
- 使用者可在現有編輯表單修正 unresolved items，再保存為 Build JSON 1.0。
- 保存時不能偷偷吞掉 unresolved 原始資訊；若仍不能符合 1.0 schema，應阻止保存或清楚標記。

## 驗證方式

- 用至少一份 draft-1 AI JSON import smoke：成功生成 1.0 candidate。
- 人為放入模糊 / 無法匹配的 skill、base、modifier、area，UI 能標出並允許手動修正。
- 保存後通過 Build JSON 1.0 validation，BD Manager reload 可正常顯示。
- `npm.cmd run check:encoding`、`npm.cmd run check:format`、`npm.cmd run build` Pass；如改 Rust，`cargo clippy -- -D warnings` Pass。

## 成功標準

- draft-1 JSON 可以從 BD Manager import，並生成 Build JSON 1.0 candidate。
- catalog 能自動處理的 refs 被正常轉成 1.0 refs；不能處理的點有可操作標記。
- 使用者完成修正後能保存為 1.0 schema build。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`：draft-1 → 1.0 conversion support status。
- `docs/CREATE_BUILD.md`：AI 生成 JSON 匯入與人工修正流程。
- `docs/USER_GUIDE.md`：BD Manager import / unresolved marker 使用方式。
- `docs/SPRINTS.md` task status。

## Dependencies

- I032-01 提供 draft-1 prompt / schema。
- I032-02 提供 draft 檢視與編輯基礎。
- I030-09 提供 Build JSON 1.0 runtime / validation 基礎。

## 決策記錄

待 Step 4 execution plan。

## 成果

待 Step 4 / Step 5 回填。
