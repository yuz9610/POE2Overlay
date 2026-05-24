# I030-07 Build JSON locale schema

> **文檔目的**：本文件定義 Sprint 7 中 I030-07 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 passive schema；passive 仍屬 I004 系列 task。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-07 Build JSON 多語 schema |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I030-01 |

## 需求

定義 build JSON 的新多語 schema，覆蓋目前已有的 build 顯示欄位、locale / source locale / fallback / migration 契約，讓 BD Manager 與 Overlay 能按新資料模型讀取 build。

## Scope

- 定義 build JSON 中可本地化欄位的資料結構。
- 定義 `schemaVersion` 升級策略與舊 build migration 契約。
- 定義 build language / source locale / display locale 的關係。
- 更新 `docs/BUILD_JSON.md` 與必要 schema 檢查規則。
- 與 I030-03 的 migration 範圍對齊。

Non-goals：

- 不定 passive schema。
- 不做 AI prompt 大改；除非 schema 變更需要短摘要連結。
- 不做發布 gate I032-03。

## 驗證方式

- `docs/BUILD_JSON.md` 描述新 schema 與 migration 規則。
- 若更新 schema check，執行對應 npm check。
- `npm.cmd run check:encoding`。

## 成功標準

- 現有 build JSON 可以被 I030-03 migration 到新 schema。
- BD Manager / Overlay 後續可依 I030-04 讀取多語 build 顯示欄位。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`
- `docs/CREATE_BUILD.md`（如 build authoring 流程受影響）
- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`

## Dependencies

- I030-01 全鏈路 locale 架構。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
