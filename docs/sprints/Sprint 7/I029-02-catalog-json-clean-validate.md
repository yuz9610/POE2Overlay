# I029-02 Catalog JSON clean and validate

> **文檔目的**：本文件定義 Sprint 7 中 I029-02 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 poe2db raw 抓取 orchestration、diff 報告、DB 導入或 app runtime 顯示；分別由 I029-01 / I029-03 / I029-04 / I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-02 Catalog JSON 清洗與校驗 |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I029-01 |

## 需求

將 I029-01 產出的 poe2db staging data 清洗成可被 catalog pipeline 接續使用的 normalized JSON，並建立可重複執行的 validation，確保 areas、sections、maps、towns、skills、item bases、modifiers 等 domain data 符合 I030 catalog locale schema 與 source id 規則。

## Scope

- 讀取 I029-01 約定 staging 目錄，不重新決定抓取 URL 或 locale mapping。
- 將 raw / lightly structured staging data 清洗成 normalized JSON。
- 驗證 locale set、`displayName` fallback、`clientAliases`、source URL、poe2db slug、row count 與必要 source metadata。
- 驗證 areas / maps / towns 使用 poe2db locale-independent slug 作為 id（例如 `The_Riverbank`），並保留三語 display name。
- 驗證 skills / item bases 使用 poe2db page slug 或 item slug；modifiers 使用 modifier family id 作為 primary id。
- 檢查重複 id、同 locale name collision、缺失翻譯、空值、無法追溯 source 的 row。
- 產出 validation summary，讓 I029-03 可以生成 diff report。

Non-goals：

- 不抓取 poe2db；由 I029-01 完成。
- 不產出人工確認用 schema diff 報告；由 I029-03 完成。
- 不導入 `catalog.db`；由 I029-04 完成。
- 不改 Overlay / BD Manager / Catalog Dev runtime 讀取。
- 不補人工 hint / reward design 內容，只處理 catalog source data 的清洗與校驗。

## 驗證方式

- 對 I029-01 smoke staging data 執行 clean / validate。
- validation 能清楚列出錯誤、warning 與 row counts。
- 至少覆蓋代表資料：
  - area：`The_Riverbank`
  - skill：`Boneshatter`
  - item base：`Crude_Claw` 或同類 base item
  - modifier：modifier family id
- `npm.cmd run check:encoding`。
- `git diff --check`。
- 若新增 scripts，補跑對應 format / test / build 檢查。

## 成功標準

- I029-03 可以直接讀 normalized JSON 與 validation summary 生成 diff，不需要理解 poe2db raw HTML / raw staging 細節。
- 清洗後資料符合 `docs/CATALOG_LOCALE_SCHEMA.md` 對 id、display name、locale fallback、source metadata 的要求。
- validation failure 不會靜默產出可導入資料。

## 需要同步哪些文檔

- `docs/SPRINTS.md`
- `docs/sprints/README.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（若清洗規則反向修正 schema）
- `docs/CATALOG_SQLITE.md` / `docs/CATALOG_DB_SCHEMA.md`（若 normalized JSON contract 影響後續導入）
- `docs/ARCHITECTURE.md`（若新增資料 staging / script 目錄）

## Dependencies

- I029-01 需先定義抓取 orchestration 與 staging contract。

## 實作要點

- 清洗輸出應與 raw staging 分離，避免後續 diff / import 誤讀未驗證資料。
- validation summary 應可被人讀，也應可被 I029-03 腳本讀取。
- modifier 以 family id 為主，不以 tier row 或 locale display name 當 primary id。
- 對 locale 缺頁、欄位缺失與 source row 解析失敗分級處理，避免全部變成模糊錯誤。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
