# I029-02 Catalog JSON clean and validate

> **文檔目的**：本文件定義 Sprint 7 中 I029-02 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 poe2db raw 抓取 orchestration、diff 報告、DB 導入或 app runtime 顯示；分別由 I029-01 / I029-03 / I029-04 / I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-02 Catalog JSON 清洗與校驗 |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done |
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
- **Catalog Dev Pipeline**：清洗／校驗 UI + Rust IPC（與 fetch 互斥背景 job）。

Non-goals：

- 不抓取 poe2db；由 I029-01 完成。
- 不產出人工確認用 schema diff 報告；由 I029-03 完成。
- 不導入 `catalog.db`；由 I029-04 完成。
- 不改 Overlay / BD Manager / Catalog Dev **areas 列表 runtime 讀取**（仍讀 catalog.db）。
- 不補人工 hint / reward design 內容，只處理 catalog source data 的清洗與校驗。
- 本 task 不組裝完整 `sections[].maps[]` 層級（flat area page records + filtered act index）。

## 驗證方式

- 對 I029-01 smoke staging data 執行 clean / validate。
- validation 能清楚列出錯誤、warning 與 row counts。
- 至少覆蓋代表資料：
  - area：`The_Riverbank`
  - skill：`Boneshatter`
  - item base：`Crude_Claw` 或同類 base item
  - modifier：modifier family id
- Catalog Dev Pipeline → 煙測清洗／校驗。
- `npm.cmd run check:encoding`。
- `git diff --check`。
- `npm.cmd run build`、`cargo clippy -- -D warnings`。

## 成功標準

- I029-03 可以直接讀 normalized JSON 與 validation summary 生成 diff，不需要理解 poe2db raw HTML / raw staging 細節。
- 清洗後資料符合 `docs/CATALOG_LOCALE_SCHEMA.md` 對 id、display name、locale fallback、source metadata 的要求。
- validation failure 不會靜默產出可導入資料。

## 需要同步哪些文檔

- `docs/SPRINTS.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`
- `docs/ARCHITECTURE.md`
- `docs/ENCODING.md`
- 本 task doc

## Dependencies

- I029-01 需先定義抓取 orchestration 與 staging contract。

## 實作要點

- 清洗輸出與 raw staging 分離（`data/poe2db-normalized/`）。
- validation summary 可讀且可被 I029-03 腳本讀取。
- modifier 以 family id 為主；tier 用 deterministic rowKey。
- Act index junk slug 在 fetch 阶段改为 section 表发现（I029-01 Fetch-Areas 同步修订）。
- fetch 與 process 背景 job 互斥。

## 決策記錄

- **Node orchestrator**（`process_poe2db_catalog.mjs`）+ domain clean modules；與 `check_build_schema.mjs` 慣例一致。
- **Areas（2026-05-24 修订）**：fetch 从 `Act` → 7 section → Area 表发现 map；clean 产出 `areas/sections/{slug}.json` + `map-records.json`；不再使用 Act 索引 junk slug。
- **Item bases（2026-05-24 修订）**：normalized 按 `item-bases/{categorySlug}.json` 分文件。
- **缺 locale 翻譯**：warning；blocking duplicate id / missing sourceLocale：error。
- **Catalog Dev**：Pipeline Tab UI（抓取／清洗／後續步驟）+ 共用範圍／語系勾選；`catalog_process_runner.rs` IPC；部分清洗只覆寫勾選 domain。

## Step 4 execution plan（2026-05-24，已確認）

1. Node util + clean/validate modules + npm scripts
2. Rust `catalog_process_runner.rs` + catalog-dev IPC + fetch/process 互斥
3. Catalog Dev PipelinePanel 清洗／校驗 section
4. Docs：`CATALOG_LOCALE_SCHEMA` normalized contract、`ARCHITECTURE`、`ENCODING`
5. Smoke：`npm run process:poe2db:smoke` + build/clippy

## 验收操作与 log 对照表

| 手动步骤 | 预期 log / 输出 | 最低 level |
|----------|-----------------|------------|
| `npm.cmd run process:poe2db:smoke` | exit 0；`validation-summary.json` → `state: passed` | — |
| Catalog Dev Pipeline → 煙測清洗／校驗 | UI running → completed；validation 摘要 errorCount=0 | info |
| `logs/catalog_dev.log` | `catalog-dev-rust-process` starting / process finished | info |
| `logs/catalog_dev.log` | `catalog-dev-ui-pipeline` process.start / process.status.changed | info / debug |

## 成果

### Step 4 verification（2026-05-24）

| 項目 | 結果 |
|------|------|
| `npm.cmd run process:poe2db:smoke` | Pass（`state: passed`；errors 0） |
| Normalized 代表记录 | `areas/sections/Act_1.json` 含 `The_Riverbank`；`item-bases/Claws.json`；`Boneshatter`；modifier families |
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run build` | Pass |
| `cargo clippy -- -D warnings` | Pass |
| Catalog Dev Pipeline UI | IPC + UI 已就緒；手動 UI smoke 留 Step 5 |

**交付：**

- CLI：`scripts/process_poe2db_catalog.mjs` + `scripts/poe2db/clean-*.mjs` + `validate-catalog.mjs`
- 输出：`data/poe2db-normalized/`（与 staging 分离）
- Rust：`catalog_process_runner.rs`；fetch/process 互斥
- UI：Pipeline **清洗與校驗** section + validation 摘要
- npm：`process:poe2db` / `process:poe2db:smoke`

**Follow-up（不挡 Step 5）：** 完整 sections 组装；I029-03 diff 消费 normalized contract。

### Step 5 acceptance（2026-05-22）

| 項目 | 結果 |
|------|------|
| `npm.cmd run process:poe2db:smoke` | Pass（4 domains · 3 locales；errors 0） |
| 部分清洗 smoke（`--domains areas --locales zh-TW`） | Pass；未選 domain normalized 保留 |
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run build` / `cargo clippy -- -D warnings` | Pass |
| Catalog Dev Pipeline UI | Tab（抓取／清洗／後續步驟）；摘要含語系數；Accept 確認 |

**Step 5 追加交付：**

- 抓取／清洗均可選 `domains` + `locales`（IPC + CLI + UI 共用勾選器）
- Staging / Normalized 清單 `summaryLabel`（如 `7 sections · 97 maps · 3 語系`）
- `catalog_pipeline_util.rs`；`clean-manifest.json` / `validation-summary.json` 含 `selectedDomains` / `localeCount`
