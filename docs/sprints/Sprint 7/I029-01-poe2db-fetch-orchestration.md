# I029-01 poe2db fetch orchestration

> **文檔目的**：本文件定義 Sprint 7 中 I029-01 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 catalog JSON 清洗、schema diff、DB 導入或 app 讀取；後續分別由 I029-02 / I029-03 / I029-04 與 I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-01 poe2db 抓取 orchestration |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | 無 |

## 需求

建立可重複執行的 poe2db 抓取 orchestration，將 areas、skills、item bases、modifiers 等 catalog domain data 的三語來源頁抓取到約定 staging 目錄，作為後續清洗、校驗、diff 與 DB 導入的輸入。

## Scope

- 定義 poe2db 抓取來源與 locale path mapping：
  - `zh-TW` → `/tw/`
  - `zh-CN` → `/cn/`
  - `en` → `/us/`
- 使用 Catalog Dev pipeline 的 fetch orchestration（`scripts/poe2db/fetch_poe2db_catalog.ps1` + `scripts/poe2db/Fetch-*.ps1`），能抓取 I030 catalog locale schema 需要的來源頁。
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

### Step 4 execution plan（2026-05-24）

- **PS1 引擎**：`scripts/poe2db/*` + `scripts/poe2db/fetch_poe2db_catalog.ps1`；預設 `-SmokeTest`，`-Full` 全量。
- **Staging**：`data/stage/fetch/`（gitignore）；artifact envelope + `fetch-status.json` / `fetch-manifest.json`。
- **Catalog Dev 控制台**：`catalog_fetch_runner.rs` 背景 thread spawn `pwsh`；Pipeline 面板 + IPC / event；**僅 catalog-dev** 允許 shell，Overlay / BD Manager 仍禁止。
- **I029-02 handoff**：staging contract 寫入 [CATALOG_LOCALE_SCHEMA.md § Poe2DB Staging Contract](../../CATALOG_LOCALE_SCHEMA.md#poe2db-staging-contract-i029-01)。

### Diagnostic logging plan

| 驗收操作 | 預期 log 文件 / target / 關鍵字 | 最低 level |
|----------|----------------------------------|------------|
| Catalog Dev Pipeline → Smoke fetch | `logs/catalog_dev.log` / `catalog-dev-rust-fetch` / `starting fetch`、`fetch finished` | info |
| Catalog Dev Pipeline UI | `logs/catalog_dev.log` / `catalog-dev-ui-pipeline` / `fetch.start`、`status.changed`、`refresh.ready` | info / debug |
| CLI smoke fetch | stdout manifest path；`fetch-manifest.json` `hardFailureCount: 0` | — |

## 成果

### Step 4 implementation result（2026-05-24）

- 新增 poe2db orchestration：
  - `scripts/poe2db/Poe2DbCommon.ps1`、`Fetch-Areas.ps1`、`Fetch-Skills.ps1`、`Fetch-ItemBases.ps1`、`Fetch-Modifiers.ps1`
  - `scripts/poe2db/fetch_poe2db_catalog.ps1`
  - `npm run fetch:poe2db:smoke` / `fetch:poe2db:full`
- Staging contract：`data/stage/fetch/` + envelope JSON + status / manifest；`check:encoding` 跳過 `data/stage/`。
- Catalog Dev 整合：
  - Rust `catalog_fetch_runner.rs`：background thread + `start_catalog_fetch` / status / manifest / staging domain IPC
  - Event `catalog-fetch-status-changed`
  - UI `src-catalog-dev/pipeline/PipelinePanel.tsx`（Pipeline  rail）
- 文檔：`ARCHITECTURE.md`、`CATALOG_LOCALE_SCHEMA.md`、`ENCODING.md`、`SPRINTS.md`

### 验收操作与 log 对照表

| 手動步驟 | 預期結果 |
|----------|----------|
| `npm.cmd run fetch:poe2db:smoke` | exit 0；`data/stage/fetch-smoke/` 含 areas / skills / item-bases / modifiers 代表 artifact（三語 where applicable） |
| 檢查 `The_Riverbank.*.json`、`Boneshatter.*.json`、`Claws.*.json` | `meta.sourceUrl` / `locale` / `fetchedAt` 正確 |
| `npm.cmd run tauri -- dev --target catalog-dev` → Pipeline → Smoke fetch | UI 顯示 running → completed；`logs/catalog_dev.log` 有 `catalog-dev-rust-fetch` |
| `npm.cmd run check:encoding` / `npm.cmd run build` / `cargo clippy -- -D warnings` | pass |

### Step 4 verification（2026-05-24）

| 項目 | 結果 |
|------|------|
| `npm.cmd run fetch:poe2db:smoke` | Pass（hard failures 0） |
| `npm.cmd run check:encoding` | Pass |
| `npm.cmd run build` | Pass |
| `cargo clippy -- -D warnings` | Pass |
| Catalog Dev Pipeline UI | 未在本 session 手動 smoke（CLI + IPC 已就緒） |

### Step 5 acceptance（2026-05-24）

| 項目 | 結果 |
|------|------|
| `npm.cmd run fetch:poe2db:smoke` | Pass（hard failures 0；`discoveredTotal: 18`） |
| Staging 代表页 metadata | Pass（`The_Riverbank.zh-TW.json` 等含 `sourceUrl` / `locale` / `fetchedAt`） |
| Catalog Dev Pipeline → 烟测 | Pass（`logs/catalog_dev.log`：`pwsh exit code=Some(0)`、`state=completed`） |
| 选域 full fetch / Resume / discover 进度 | Pass（session 内验收；非原 Step 4 最小 scope，已交付） |
| `npm.cmd run check:encoding` / `build` / `clippy` | Pass（Accept 前复跑） |

**Accept 备注：**

- 全量 areas 对部分 Act 索引 slug（如 `patreon`、`Endgame`）会 hard fail；orchestrator 正确记录错误，留待 I029-02 或 follow-up 过滤。
- 反复跑：**同路径 artifact 覆盖**；未选 domain 的旧文件保留；**Resume** 跳过已完整 artifact。
- 全量 skills 索引 parse 问题若仍存在，不在 smoke 验收范围。

**Follow-up（不挡 Accept）：** Act 索引 junk slug 过滤；可选「清空 staging」控制。
