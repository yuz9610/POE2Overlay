# I029-01 poe2db fetch orchestration

> **文檔目的**：本文件定義 Sprint 7 中 I029-01 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 catalog JSON 清洗、schema diff、DB 導入或 app 讀取；後續分別由 I029-02 / I029-03 / I029-04 與 I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-01 poe2db 抓取 orchestration |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | 無 |

## 需求

建立可重複執行的 poe2db 抓取 orchestration，將 areas、skills、item bases、modifiers 等 catalog domain data 的三語來源頁抓取到約定 staging 目錄，作為後續清洗、校驗、diff 與 DB 導入的輸入。

## Scope

- 定義 poe2db 抓取來源與 locale path mapping：
  - `zh-TW` → `/tw/`
  - `zh-CN` → `/cn/`
  - `en` → `/us/`
- 擴展或新增 `collect_poe2db_*.ps1` / scripts orchestration，能抓取 I030 catalog locale schema 需要的來源頁。
- 產出約定 staging 目錄與檔名規則，讓 I029-02 可以接續清洗與 schema validation。
- 覆蓋至少下列 domain source：
  - areas / sections：`/tw/Act` 與 area pages。
  - skills：skill/support/spirit/lineage gem page slugs。
  - item bases：category pages（如 `Claws`）與 item rows。
  - modifiers：`Modifiers` 與 category `#ModifiersCalc` 來源。
- 記錄抓取 metadata：source URL、locale、fetchedAt、source page slug、row count 或 basic summary。
- 同步必要文檔，說明 staging contract 與後續 handoff。

Non-goals：

- 不清洗成最終 catalog schema；由 I029-02 完成。
- 不做 schema diff 報告；由 I029-03 完成。
- 不導入 `catalog.db`；由 I029-04 完成。
- 不改 Overlay / BD Manager / Catalog Dev runtime 讀取；由 I030-04 或後續 task 完成。
- 不批量補全人工 hint / rewards 內容。

## 驗證方式

- orchestration 可以在本機以 PowerShell 7+ 執行，並產出約定 staging files。
- staging files 含三語 source URL / locale / fetchedAt / source slug metadata。
- 至少 smoke-test 一組代表頁：
  - area：`The_Riverbank`
  - skill：`Boneshatter`
  - item base category：`Claws`
  - modifiers：`Modifiers` 或 `Claws#ModifiersCalc`
- `npm.cmd run check:encoding`。
- 若新增或修改 scripts，依範圍補跑相關 format / build 檢查。

## 成功標準

- I029-02 可以直接讀 staging 目錄，不需要重新決定抓取 URL、locale mapping 或檔名 contract。
- 抓取輸出保留足夠 source metadata，讓後續清洗可追溯到 poe2db 原頁。

## 需要同步哪些文檔

- `docs/SPRINTS.md`
- `docs/sprints/README.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（若抓取 contract 反向修正 schema source rules）
- `docs/CATALOG_SQLITE.md` / `docs/CATALOG_DB_SCHEMA.md`（若 staging contract 影響後續 DB migration 描述）
- `docs/ARCHITECTURE.md`（若新增頂層 script / data staging 目錄）

## Dependencies

- 無。

## 實作要點

- 優先沿用既有 poe2db 收集腳本與 PowerShell 7+ 初始化慣例。
- staging 產物應放在不會被 runtime 誤讀的位置；若是大型或中間產物，應確認 git ignore / commit policy。
- 對網路失敗、單頁解析失敗與 locale 缺頁要有清楚錯誤摘要，避免靜默產出半套資料。
- 抓取 orchestration 只負責 raw / lightly structured staging；不要在本 task 內把資料清洗成 final schema。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
