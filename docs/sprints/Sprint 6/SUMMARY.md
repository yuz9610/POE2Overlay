# Sprint 6 Summary

> **文檔目的**：本文件是 Sprint 6 的收尾摘要，保存 sprint outcome、完成 task、主要決策、文檔同步與驗證結果。
> **不負責**：不作為未來 task 的唯一來源；下一步安排以 [SPRINTS.md](../../SPRINTS.md) 的 Task List 為準。

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 6 |
| Goal | 建立 Catalog 基礎設施：第三 exe `poe2-catalog-dev`、dev `--target` 編排、release 三 exe 打包；並讓 Overlay dev 模式可內聯維護 area hint / rewards。 |
| Status | Done |

## Outcome summary

Sprint 6 完成 **Catalog 維護工具的第一層基礎**：維護者現在有獨立的 `poe2-catalog-dev` app 可以唯讀檢視 areas catalog，dev / release 流程也正式支援 Overlay、BD Manager、Catalog Dev 三個 exe。

同時，Overlay dev 模式可直接在區域卡編輯 `areas.json` 中既有的 hint / rewards；town 回城場景會寫上一張 map 的 `townHint` 與 town reward label。這讓目前資料修正可以先在 Overlay 中快速完成，Catalog Dev DB 編輯則留給後續 `I027-02`。

Sprint 6 無 in-progress task。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I027-01 | 新增 `poe2-catalog-dev` 第三 exe、Catalog Dev 唯讀 UI、dev `--target`、release / portable 三 exe 打包 | Accept `f08796f`；`check:encoding`、`npm.cmd run build`、`cargo clippy -- -D warnings`、`npm.cmd run tauri -- build`、`logs/catalog_dev.log` |
| ad-hoc-009 | Overlay dev 區域卡 hint / rewards 內聯編輯；map 寫 hint/rewards，town 寫上一張 map 的 `townHint` + town label rewards | Accept 2026-05-23；`logs/overlay.log` 對照 edit toggle、save、reload |

## Incomplete / moved / blocked tasks

無。Sprint 6 排入的 task 均已 Done。

## Major decisions

- `poe2-catalog-dev` 成為第三 Tauri binary，release / portable 與 Overlay、BD Manager 一起打包。
- `npm.cmd run tauri -- dev --target overlay|bd-manager|catalog-dev|all` 成為 dev 編排入口；未指定時預設 `all`。
- Release build 維持單一入口 `npm.cmd run tauri -- build`，以一次 Vite build + 一次 `cargo build --release --bins` 產出三個 exe，不預設產生 installer。
- Catalog Dev v1 只讀；DB 寫入留 `I027-02`。
- Areas catalog 在 Catalog Dev 中按 Areas -> Sections -> Maps 呈現，town 是 `order=0` 的特殊 map entry，順序遵循 `areas.json`。
- Overlay dev 編輯先寫 `areas.json`，並支援保存後 reload hints；這是資料修正的臨時高效率入口，不取代後續 Catalog Dev DB 編輯。

## Docs sync summary

已同步：`README.md`、`docs/ARCHITECTURE.md`、`docs/AREAS_JSON.md`、`docs/USER_GUIDE.md`、Sprint 6 task docs、`docs/SPRINTS.md`。

新增本 summary：`docs/sprints/Sprint 6/SUMMARY.md`。

## Verification summary

| 命令 / log | Sprint 6 |
|------------|----------|
| `npm.cmd run check:encoding` | 通過 |
| `npm.cmd run build` | 通過；Vite 產出 `catalog-dev.html` |
| `cargo clippy -- -D warnings` | 通過 |
| `npm.cmd run tauri -- build` | 通過；產出 `poe2-area-overlay.exe`、`poe2-bd-manager.exe`、`poe2-catalog-dev.exe` |
| `logs/catalog_dev.log` | 包含 `startup`、`setup complete`、`load_areas_catalog_summary ready areas=90`、`areas.load.ready {"count":90}`、`area.select` |
| `logs/overlay.log` | ad-hoc-009 驗收對照通過：edit toggle、dev edit save、catalog reload |

## Next sprint handoff

| Task | 說明 |
|------|------|
| I030-01 | 全鏈路 locale 架構決策；下一輪使用者已明確希望先做多語言 foundation |
| I030-02 | Catalog DB 多語 schema；建議在 Step 2 / Step 3 中收窄為「現有資料多語 schema」，不含 passive schema |
| I027-02 | Catalog Dev DB 編輯；建議等待 I030 locale / schema foundation 後再做，避免返工 |
| I029-01 | poe2db 抓取 orchestration；建議等待 locale / staging schema 定義後再做 |
| I032-03 | 發布 gate仍 Deferred；依賴 I030 |

建議 Step 3 主軸：**I030 locale + 現有資料多語 schema foundation**。不納入 passive schema。

## SPRINTS.md status and ordering writeback

- **Current Sprint** -> 無（待 Step 3 planning）
- **Last completed sprint** -> Sprint 6（本 summary）
- **Current Snapshot**：In-progress —；Deferred — ad-hoc-005、I032-03；Active parent — I027 Started、I032 Started
- **Above The Line**：Started items 在前（I027、I032），Unscheduled 居中，Deferred / Done 在後
- **Task List**：同 parent item 連續排列，順序跟 Above The Line Items 對齊；Sprint 6 task 保持 Done

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | Step 4 / Step 5 / Step 6 節奏運轉正常；使用者明確「不需要 confirm」時可直接寫回 | No action | — |
| Project structure | 三 exe 架構清楚，但下一步 DB 寫入會受 locale schema 影響 | No action | Step 3 先排 I030 |
| Docs architecture | Catalog Dev / areas JSON / architecture 已同步；`docs/sprints/README.md` 需將 Sprint 6 從 Planned 改為 summary link | Minor cleanup | 本次收尾同步 |
| Agent entrypoints | AGENTS / workflow 規則仍可用，無需改 | No action | — |
| Product | Catalog Dev DB 編輯與 poe2db pipeline 會被多語 schema 影響 | Needs brainstorm/review | 透過 I030-01 / I030-02 在 Step 3 planning 承接 |

## Process notes

Sprint 6 把 catalog 維護從「資料散落 + 手改 JSON」推到「三 app 架構 + dev 內聯修正 + catalog-dev 唯讀檢視」。下一輪應先把 **現有資料多語 schema** 定清楚，再開 DB 編輯與 poe2db pipeline，這樣 Catalog Dev 的寫入模型不會剛做完就重來。
