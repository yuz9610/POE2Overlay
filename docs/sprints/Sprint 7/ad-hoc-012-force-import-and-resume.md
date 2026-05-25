# ad-hoc-012 強制導入 fallback、db-reimport resume 與清理清空按鈕

> **文檔目的**：本文件記錄 Sprint 7 在 ad-hoc-011 / I029-04 上線後，於導入流程實際操作中發現的三個小問題與修復；獨立成 ad-hoc 以便驗收。
> **不負責**：6 步流水線（抓取 / 清理 / 生成候選 DB / 對比 / 編輯 / 發布）整體重命名與目錄遷移（後續 task）；I027-03 瀏覽 UI；I030-04 runtime 多語遷移。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-012 強制導入 fallback、db-reimport resume、清理清空按鈕 |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done（Conditional Accept 2026-05-24） |
| Dependencies | I029-02、I029-04、ad-hoc-011 |

## 背景

ad-hoc-011 將 import staging 升級為 schemaVersion 3 + zh-TW/zh-CN/en 全語系 blocking 後，實際操作 Catalog Dev **資料管理 → 導入** 時遇到下列 UX 問題：

1. **強制導入仍 blocked**：勾選「強制導入」雖略過 validation/diff gate，但 `convert-modifiers/skills/item-bases` 內的 `requireAllLocaleValues` 仍會在缺 locale 時拋錯；UI 顯示 `Import blocked: modifiers.modText missing locales [zh-TW, zh-CN, en] for TrapAndMineThrowSpeed`。
2. **導入卡 running**：Node 寫完 staging JSON 後狀態為 `phase: json-done` / `state: running`，下一步由 Rust 在同一 thread 接續做 db reimport（約 60–90 秒）；若 app 中途 crash／重啟，`import-status.json` 永久停在 `running`，UI 也沒有時間估計訊息。
3. **清理 tab 缺清空**：抓取 / 對比 / 導入 都有「清空」按鈕，清洗（清理）只有執行按鈕；後端 `clear_poe2db_normalized` 早就存在，UI 沒接。

## Scope

- `scripts/poe2db/import/import-util.mjs`：新增 `fillMissingLocaleValues` / `prepareLocaleValuesForImport`；強制模式下以 `sourceLocale → zh-TW → 任一已有譯文` fallback 補齊缺 locale。
- `convert-skills.mjs` / `convert-item-bases.mjs` / `convert-modifiers.mjs`：改走 `prepareLocaleValuesForImport`，接收 `force` 參數。
- `scripts/poe2db/import_poe2db_catalog.mjs`：把 `options.force` 傳入 `importOptions`；Node 結束狀態改為 `phase: awaiting-db-reimport`。
- `src-tauri/src/catalog_import_runner.rs`：
  - `is_running()` 改為以背景 thread 是否在跑為準（不再因 `state == "running"` 永久 true）。
  - 新增 `maybe_resume_pending_db_reimport`：`get_catalog_import_status` / `start_catalog_import` 進入時若偵測 `running` + `phase ∈ { json-done, awaiting-db-reimport, db-reimport }` 且 staging JSON 完整，自動再 spawn 一條 thread 接續 db reimport。
  - `run_db_reimport_job` 抽出共用函式；db reimport 訊息改為 `Re-importing … (may take 1–2 minutes for large catalogs)`。
- `src-tauri/src/bin/catalog_json_reimport.rs`：CLI 加 `--staging-dir` / `--catalog-db` 旗標，方便手動接續或對 smoke DB 操作。
- `src-catalog-dev/pipeline/PipelinePanel.tsx`：
  - 清理 tab 加「清空 normalized」按鈕（disabled 條件 `isProcessRunning`）。
  - phase label 加 `awaiting-db-reimport: 等待寫入 catalog.db`。
  - 強制導入文案改成「略過 validation / diff gate；缺 locale 以 fallback 補齊」。
- `docs/CATALOG_LOCALE_SCHEMA.md`：強制導入 gate 行為更新（fallback）。

Non-goals：

- 不重新命名整個流水線；I027-04 後 staging 產物已統一搬到 `data/stage/`。
- 不改候選 DB 路徑（仍寫 runtime `data/catalog.db`；待後續 task 切換到 stage candidate）。
- 不改 areas import 行為。

## 驗證方式

- `npm.cmd run build`
- `npm.cmd run check:encoding`
- `cargo clippy --bin poe2-catalog-dev -- -D warnings`
- 手動：勾選強制導入 + 完整導入 → Node 寫完 staging → 等待 db reimport completed；若中途重啟 app，`get_catalog_import_status` 會自動續跑。
- `node scripts/poe2db/import_poe2db_catalog.mjs --force --domains modifiers --locales zh-TW zh-CN en`：驗 `importGate: forced`、`forceImport: true`、`warningCount: 10828`，不再拋 `Import blocked: modifiers.modText missing locales`。

## 成功標準

- 勾選強制導入後，缺 locale 不再阻擋 convert；staging 以 fallback 譯文補齊。
- 導入結束狀態必為 `completed` 或 `failed`，不會無限停在 `running`；app 重啟後可自動恢復尚未完成的 db reimport。
- 清理 tab 有「清空 normalized」按鈕，行為與其他清空一致。

## 需要同步哪些文檔

- `docs/CATALOG_LOCALE_SCHEMA.md`（已更新：強制導入 fallback）
- `docs/sprints/Sprint 7/I029-04-import-catalog-db.md`（補 post-Accept hotfix）
- `docs/SPRINTS.md`（task list 加 ad-hoc-012）
- `docs/ARCHITECTURE.md`（IPC 表現有描述已涵蓋；如未來改命名再同步）

## Dependencies

- ad-hoc-011：staging schemaVersion 3 與全語系 blocking 是強制 fallback 的觸發點。
- I029-04：import runner / db reimport 既有結構；本 task 只在其上補強。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-24 | 強制導入改為「略過 gate + fallback 補齊」 | 維護者實際需求是「即使資料缺項也先把全部塞進 DB 看一輪」 |
| 2026-05-24 | db reimport 新階段 `awaiting-db-reimport` | 讓 Node 結束 → Rust 接續之間的視窗有可辨識的 phase；`json-done` 仍保留以兼容歷史 status 檔 |
| 2026-05-24 | resume 採用 status 檔 + report 檔雙重檢查 | 避免誤把已完成或孤兒 status 重新觸發 db reimport |
| 2026-05-24 | 清理清空按鈕只接既有 IPC | 後端早存在，本次只補 UI |

## Execution plan（Step 4）

1. `import-util.mjs` + 三支 convert 改為 `prepareLocaleValuesForImport`；`import_poe2db_catalog.mjs` 傳 `force`。
2. `catalog_import_runner.rs`：抽 `run_db_reimport_job`；改 `is_running`；加 `maybe_resume_pending_db_reimport`；`get_catalog_import_status` / `start_catalog_import` 入口呼叫。
3. `catalog_json_reimport` CLI 加 `--staging-dir` / `--catalog-db`。
4. UI：清空 normalized 按鈕；新 phase label；強制導入文案。
5. `npm run build` / `cargo clippy --bin poe2-catalog-dev -- -D warnings` / `check:encoding`。

## 成果

| 項目 | 狀態 |
|------|------|
| import-util fallback + convert 改寫 | Done |
| Node `--force` 透傳 + 新 phase | Done |
| Rust resume + 共用 db reimport job | Done |
| CLI flags（staging-dir / catalog-db） | Done |
| 清理清空按鈕 + UI 文案 | Done |
| `CATALOG_LOCALE_SCHEMA.md` | Done |
| 手動 smoke + Step 5 Accept | Conditional（CLI force fallback Pass；UI 端到端 / resume / 清空按鈕待後續實際操作驗證） |

### 驗收 log（Step 5 回填，Conditional Accept 2026-05-24）

| 檢查 | 結果 | 備註 |
|------|------|------|
| `npm run build` | Pass | tsc + Vite 全綠 |
| `cargo clippy --bin poe2-catalog-dev -- -D warnings` | Pass | `catalog_import_runner` resume 機制、`catalog_json_reimport` CLI flags |
| `npm run check:encoding` | Pass | 395 files |
| `node scripts/poe2db/import_poe2db_catalog.mjs --force --domains modifiers --locales zh-TW zh-CN en` | Pass | `importGate: forced`、`forceImport: true`、warning 10828；不再拋 `Import blocked: modifiers.modText missing locales` |
| UI **強制完整導入** 端到端 → completed | Conditional | log 尚未紀錄；human 已 Conditional Accept |
| UI **清理 → 清空 normalized** 按鈕 | Conditional | log 尚未紀錄 `cleared normalized`；human 已 Conditional Accept |
| Orphan running auto-resume（重啟 app 後續跑 db-reimport） | Conditional | log 尚未紀錄 `resumed pending catalog.db reimport`；human 已 Conditional Accept |

### Conditional Accept 條件

- CLI 層級 force fallback 已驗證（modifiers domain 全語系強制導入成功，無 blocking 錯誤）。
- UI 端的三項功能（強制完整導入完成、清空 normalized 按鈕、orphan resume）程式邏輯已實作並通過 build / clippy / encoding，但尚未在 `logs/catalog_dev.log` 留下實際觸發紀錄。
- 若後續實際操作發現 UI 端任一路徑失敗（例如 db-reimport 仍卡 running、清空按鈕無效、resume 重啟後仍停在 awaiting-db-reimport），另開 follow-up。
