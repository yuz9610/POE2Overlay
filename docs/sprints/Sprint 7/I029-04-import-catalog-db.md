# I029-04 Import catalog database

> **文檔目的**：本文件定義 Sprint 7 中 I029-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 poe2db 抓取、staging 清洗校驗、diff 報告或 UI 本地化顯示；分別由 I029-01 / I029-02 / I029-03 / I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-04 導入 catalog.db |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I029-03 |

## 需求

在 I029-03 diff report 經確認後，建立可重複執行的導入流程，將已驗證的 catalog normalized JSON 導入目前 catalog storage / `catalog.db` pipeline，使 Overlay、BD Manager 與 Catalog Dev 後續能讀取同一份穩定 catalog 資料。

## Scope

- 讀取 I029-02 normalized JSON 與 I029-03 diff artifact。
- 在 blocking diff 或 validation failure 存在時拒絕導入。
- 導入 areas / sections / maps / towns / rewards / hints 以及 skills / item bases / modifiers 等 catalog domain data。
- 保留 source metadata：poe2db URL、locale path、source slug、fetchedAt 或 import batch。
- 尊重 I030 schema 決策：display name 只做 display / lookup，identity 使用 stable id；modifiers 使用 modifier family id。
- 同步更新 catalog DB / source pipeline 文檔，明確 source-of-truth 與 generated artifact 邊界。
- 保持 Overlay / BD Manager / Catalog Dev 讀取契約可追溯，為 I030-04 多語讀取與顯示提供資料基礎。

Non-goals：

- 不自動接受未審核 diff。
- 不在本 task 大改 app UI；app runtime display 由 I030-04 驗收。
- 不負責 poe2db 網路抓取或 HTML parser。
- 不新增 Catalog Dev DB 編輯 UI；那是 I027-02。

## 驗證方式

- 使用已通過 I029-02 / I029-03 的 sample 或 real catalog artifacts 執行 import。
- import 前 blocking gate 生效；失敗時不留下半套資料。
- 匯入後可用既有 catalog 讀取命令 / tests / smoke check 確認 row count 與代表 id。
- 至少檢查代表資料：
  - `The_Riverbank`
  - `Boneshatter`
  - `Crude_Claw` 或同類 base item
  - modifier family id
- `npm.cmd run check:encoding`。
- `git diff --check`。
- 若改 Rust / SQLite / TS 讀取，補跑 `cargo test` / `cargo check` / `npm.cmd run build` 中與範圍匹配的檢查。

## 成功標準

- 導入流程可重複執行，且不依賴手工編輯 DB。
- import gate 能阻止未驗證或未確認 diff 的資料進入 catalog storage。
- 後續 I030-04 可以基於導入後資料實作多語讀取與顯示，不需要重新定義 I029 pipeline contract。

## 需要同步哪些文檔

- `docs/SPRINTS.md`
- `docs/sprints/README.md`
- `docs/CATALOG_SQLITE.md`
- `docs/CATALOG_DB_SCHEMA.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（若導入規則反向修正 schema）
- `docs/ARCHITECTURE.md`（若新增 import command / generated artifact policy）

## Dependencies

- I029-03 需先產出並確認 diff report。

## 實作要點

- 明確區分 source data、normalized staging、diff artifact、generated DB；不要讓 runtime 讀到未驗證 staging。
- import 應有 transaction / rollback 語意，避免半導入。
- 儘量讓導入命令可以在本機與 CI 使用相同入口。
- 若目前 repo 尚未完全定案 catalog source-of-truth，先在 execution plan 中定義最小可行導入邊界，再同步文檔。

## 決策記錄

- **Import 來源 = I029-02 normalized → staging JSON（v2 runtime shape）→ Rust `import_resource_from_path`**；**不修改** `data/` legacy JSON（`legacyJsonUpdated: false`）。
- **Full 目標 = `data/catalog.db`**；**Smoke 目標 = `data/poe2db-test/catalog.db`**（不覆寫 runtime DB）。
- **Areas**：I029-04 僅 diff match-report，**不寫** `areas.json` 或 areas DB（I030-04 再 migration）。
- **Gate**：validation + diff `importGate`；`confirmWarnings` / `force` 與 Catalog Dev UI 一致。
- **入口**：僅 Catalog Dev Pipeline **導入** Tab + Rust IPC（**無 npm import CLI**）。
- **Transaction**：per-resource import（非整次 import 單一 transaction；Accept 已知限制）。

## Step 4 execution plan（2026-05-24，已確認）

1. Node `import_poe2db_catalog.mjs` + `scripts/poe2db/import/*`
2. Rust `catalog_json_reimport.rs` + `catalog_import_runner.rs` + CLI `catalog_json_reimport`
3. Catalog Dev Pipeline Import Tab + IPC
4. Smoke / full 路徑分離（`catalog_pipeline_util` → `poe2db-test/`）
5. Docs：`CATALOG_LOCALE_SCHEMA` import contract、`ARCHITECTURE` IPC

## 驗收記錄（2026-05-24）

**Smoke 管線（`data/poe2db-test/`）：**

- validation → diff `importGate: passed` → import `completed` / `phase: done`
- `import-report.json`：`catalogDbPath: data/poe2db-test/catalog.db`，`legacyJsonUpdated: false`，`dbReimportPending: false`
- 代表資料：Boneshatter、Crude_Claw、ColdDamage tiers、`The_Riverbank` ↔ 河岸（match-report）

**Runtime 還原（不影響 Overlay / BD Manager）：**

- legacy JSON 與 repo HEAD 一致（無 diff）
- 刪除受 smoke 污染的 runtime `data/catalog.db`；`cargo run --bin catalog_json_reimport` 自 legacy JSON 重建完整 catalog

**Accept 後 hotfix（BD Manager 啟動卡住）：**

- 根因：刪 DB 後 parallel lazy import 留下不完整 `catalog.db`（`gems` 為 0），開 build 詳情時 catalog IPC 長時間阻塞
- 修復：`catalog_import_lock.rs` 串行 import、`busy_timeout(60s)`、BD Manager 詳情 loading 提示

**Accept 後 hotfix（強制導入卡 running；ad-hoc-012）：**

- 根因 1：勾選強制導入時，validation/diff gate 雖略過，但 convert 階段 `requireAllLocaleValues` 仍會在缺 locale 時拋錯（ad-hoc-011 引入）。
- 根因 2：`is_running()` 以 `state == "running"` 判斷，Node 寫完 staging JSON（`phase: json-done`）後若 app 重啟，db reimport 不會接續，UI 永久停在 running。
- 根因 3：清理（清洗）tab 沒有清空按鈕，後端 `clear_poe2db_normalized` 早就存在。
- 修復（ad-hoc-012）：
  - `import-util.mjs` 新增 `prepareLocaleValuesForImport`，強制模式用 `sourceLocale → zh-TW → 任一` fallback 補齊；三支 convert 接 `force` 參數。
  - `catalog_import_runner.rs` `is_running` 改看 thread；`maybe_resume_pending_db_reimport` 在 `get_catalog_import_status` / `start_catalog_import` 偵測 orphan running 並自動續跑；新階段 `awaiting-db-reimport`。
  - `catalog_json_reimport` CLI 加 `--staging-dir` / `--catalog-db`。
  - 清理 tab 加「清空 normalized」按鈕。
- 詳見 [ad-hoc-012](./ad-hoc-012-force-import-and-resume.md)。

**Pipeline 命名後續：**

- 2026-05-24 決策將 I029 流水線改為 6 步：抓取 → 清理 → 生成候選 DB → 對比 → 編輯 → 發布；產物統一 `data/stage/<step>/`。本 task 已 Accept，相關後續工作（生成寫 stage candidate DB、對比改 DB-only、編輯 IPC、發布備份）由後續 task 拆分；本 doc 僅作為舊命名的歷史紀錄。

**驗證命令：**

- `npm.cmd run check:encoding` — OK
- `npm.cmd run build` — OK
- `cargo check --bin poe2-catalog-dev` — OK
- `cargo check --bin poe2-bd-manager` — OK

## 成果

**Accept 2026-05-24**

- Node `import_poe2db_catalog.mjs` + `scripts/poe2db/import/*`：normalized → staging JSON + import gate / report。
- Rust `catalog_json_reimport.rs`、`catalog_import_runner.rs`、CLI `catalog_json_reimport`：staging JSON → SQLite（可選 `catalogDbPath`）。
- Catalog Dev Pipeline **導入** Tab；IPC `start_catalog_import` / `get_catalog_import_status` / `get_catalog_import_report`；event `catalog-import-status-changed`。
- Smoke 產物隔離於 `data/poe2db-test/{staging,normalized,diff,import,catalog.db}`（gitignore）；full 寫入 `data/catalog.db`。
- Import status：Node 結束於 `running`/`json-done`；Rust 寫入最終 `import-status.json`（db-reimport / done）。
- `paths::init_data_dir` idempotent；`catalog_import_lock` + SQLite busy timeout（post-Accept）。
- 文檔：`ARCHITECTURE.md`、`CATALOG_LOCALE_SCHEMA.md`、`CATALOG_SQLITE.md`、task doc。
