# I027-03 Catalog Dev full-domain browse (new catalog schema)

> **文檔目的**：本文件定義 Sprint 7 中 I027-03 的 task scope、驗收方式與文檔同步要求。
> **不負責**：Overlay / BD Manager runtime migration（I030-04）；Catalog Dev DB 編輯與發布（I027-02 / 後續 publish task）；poe2db pipeline（I029）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I027-03 Catalog Dev 全 domain 瀏覽（新 schema） |
| Parent item | I027 Catalog 開發維護 UI |
| Sprint | Sprint 7 |
| Status | Done（Conditional Accept 2026-05-24） |
| Dependencies | I029-04, I030-02, ad-hoc-010, ad-hoc-011 |

## 需求

Catalog Dev 主界面能**瀏覽 pipeline 生成／發布後 `catalog.db` 的全部 domain**（areas、skills、item-bases、modifiers），使用 **I030-02 / schema v3** 多語 schema（`catalog_localized_text` + stable id）。**允許 breaking change**：Catalog Dev **停止** legacy v1 areas name 瀏覽與 Phase 2 占位 UI。

## Scope

- Catalog Dev UI：區域 / 技能 / 物品基底 / 詞綴 四個 domain 列表 + 詳情；locale 切換（zh-TW / zh-CN / en）。
- **areas**：catalog id + `catalog_localized_text` displayName；hint / townHint / rewards 來自 `data/areasInfo_{locale}.json`。
- **skills / item-bases / modifiers**：自 `catalog.db` 唯讀列表與詳情（含多語 display 欄位）。
- 新 Rust IPC + `src/types.ts` / `src/api/tauri.ts`；**僅**註冊於 `poe2-catalog-dev` binary。
- 移除 Catalog Dev 對 legacy `loadAreasCatalogSummary`（v1 name 表）的依賴。
- 診斷 tab：missing locale、pending id 等可選摘要。
- 文檔：`ARCHITECTURE.md` IPC 表、相關 catalog 文檔。

Non-goals：

- Overlay / BD Manager runtime 仍走 I030-04；本 task 不改其 areas 讀取。
- Catalog Dev DB 編輯（I027-02）與發布 gate。
- 改 poe2db 抓取 / 清理 / 生成 / 對比 / 發布 orchestrator 行為（areas 仍可 match-report，瀏覽層 join areasInfo）。

## 驗證方式

- Pipeline 生成候選 DB 或發布後，四 domain 可瀏覽；smoke 可指向 stage candidate DB。
- locale 切換 displayName 變化；缺譯有 fallback / 診斷。
- areas 詳情含 areasInfo hint/reward。
- `npm.cmd run build`；`cargo clippy -- -D warnings`（catalog-dev binary）；`npm.cmd run check:encoding`。
- `npm.cmd run tauri -- dev --target catalog-dev` smoke；`logs/catalog_dev.log` 對照。

## 成功標準

- Catalog Dev 不再依賴 legacy v1 areas 瀏覽路徑。
- 四 domain 均從新 schema `catalog.db`（+ areasInfo）讀取並顯示。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（Catalog Dev 讀取契約）
- `docs/sprints/Sprint 7/I030-04-app-locale-display.md`（收窄 Catalog Dev scope）

## Dependencies

- I029-04 / successor：stage candidate DB → publish `data/catalog.db`。
- I030-02：多語 schema contract。
- ad-hoc-010 / ad-hoc-011：areasInfo + catalog_localized_text。

## 決策記錄

| 日期 | 決策 | 理由 |
|------|------|------|
| 2026-05-24 | Breaking 僅限 Catalog Dev 瀏覽層 | Overlay/BD 由 I030-04 遷移 |
| 2026-05-24 | areas overlay 內容讀 `areasInfo_{locale}.json` | 與 ad-hoc-010 一致 |
| 2026-05-24 | 讀 runtime `data/catalog.db` | 已發布資料的瀏覽來源；stage candidate DB / DB 切換可後續加 |
| 2026-05-24 | 新 pipeline 命名改為抓取 → 清理 → 生成候選 DB → DB 對比 → 編輯 → 發布 | I027-03 只負責瀏覽，不承擔編輯與發布 gate |

## Execution plan（Step 4）

1. Rust `catalog_dev_browse.rs`：summary + detail IPC；areas join areasInfo + map-records；其餘 domain 讀 `catalog.db` + `catalog_localized_text`。
2. 註冊於 `run_catalog_dev()`；自 catalog-dev handler 移除 `load_areas_catalog_summary`。
3. 前端 `src-catalog-dev/`：四 domain rail + locale picker + list/inspector；保留 pipeline / diagnostics tab。
4. `src/types.ts`、`src/api/tauri.ts`、`ARCHITECTURE.md`、`CATALOG_LOCALE_SCHEMA.md` 同步。
5. `npm run build`、`cargo clippy --bin poe2-catalog-dev -- -D warnings`、`check:encoding`；手動 smoke catalog-dev。

## 成果

| 項目 | 狀態 |
|------|------|
| `catalog_dev_browse.rs` + IPC 註冊 | Done |
| Catalog Dev UI 四 domain + locale | Done |
| 移除 catalog-dev legacy areas loader | Done |
| `ARCHITECTURE.md` / `CATALOG_LOCALE_SCHEMA.md` | Done |
| clippy / build / encoding | Done（Step 4） |
| 手動 smoke + log 對照 | Conditional（areas/zh-TW Pass；其他 matrix 待後續觸發時驗證） |

### 變更摘要

- **Rust**：新模組 `src-tauri/src/catalog_dev_browse.rs`；`load_catalog_dev_browse_summary` / `load_catalog_dev_browse_detail` 僅 catalog-dev binary。
- **前端**：`src-catalog-dev/App.tsx` 重寫；`browse/CatalogBrowseList.tsx`、`browse/CatalogEntryInspector.tsx`；legacy `areas/` 元件未再引用。
- **BD Manager / Overlay**：仍使用 `load_areas_catalog_summary`（無 breaking change）。
- **Clippy**：順手修正 `catalog_json_reimport.rs`（`&Path`）、`import_catalog.rs`（needless borrow）。

### 範圍外但同 session 完成

下列改動屬於 import flow 的 UX 補強，與 I027-03 瀏覽 scope 無直接關係，已歸入 [ad-hoc-012](./ad-hoc-012-force-import-and-resume.md)：

- 強制導入缺 locale fallback（`import-util.mjs` + 三支 convert）
- `awaiting-db-reimport` phase + orphan running auto-resume
- 清理 tab「清空 normalized」按鈕
- `catalog_json_reimport` CLI `--staging-dir` / `--catalog-db`

### 驗收 log（Step 5 回填，Conditional Accept 2026-05-24）

| 檢查 | 結果 | 備註 |
|------|------|------|
| `npm run build` | Pass | tsc + Vite 全綠 |
| `cargo clippy --bin poe2-catalog-dev -- -D warnings` | Pass | catalog_dev_browse.rs + 順手修 import_catalog / catalog_json_reimport |
| `npm run check:encoding` | Pass | 395 files |
| catalog-dev smoke `areas / zh-TW` | Pass | `logs/catalog_dev.log` 18:45–18:54 三次啟動：`browse summary ready count=90` + `browse detail id=Clearfell_Encampment` 成功；無 `browse.load.failed` / `browse.detail.failed` |
| catalog-dev smoke 其他 3 domain × 3 locale matrix | Conditional | log 中尚無 skills / item-bases / modifiers / zh-CN / en 觸發紀錄；human 已 Conditional Accept，後續若發現問題開 follow-up |

### Conditional Accept 條件

- Areas / zh-TW 路徑已端到端驗證；其他 3 domain 與 zh-CN / en locale 切換尚未在 log 留下執行紀錄。
- 若後續操作發現 skills / item-bases / modifiers 任一 domain 載入錯誤或缺譯 fallback 異常，另開 follow-up（建議命名 ad-hoc-013-catalog-dev-browse-fixes）。
