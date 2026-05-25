# I027-04 Catalog Dev pipeline workflow

> **文檔目的**：本文件定義 Sprint 7 中 I027-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責重新定義多語 schema、補大量 catalog 資料，或把 Overlay / BD Manager 接入 shell / HTTP pipeline。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I027-04 Catalog Dev 資料流程優化 |
| Parent item | I027 Catalog 開發維護 UI |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I027-03, I029-01, I029-02, I029-03, I029-04 |

## 需求

Catalog Dev 的資料管理流程改為維護者可理解、可回退的六段式流程：

`抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布`

生成階段只寫候選 DB，不覆寫 runtime `data/catalog.db`；DB 對比只比較候選 DB 與既有 runtime DB；維護者可在發布前編輯候選 DB；發布階段才備份舊 DB 並 replace `data/catalog.db`。

## Scope

- Catalog Dev UI 以六段式流程呈現 pipeline 狀態、入口與結果。
- 抓取階段沿用 I029-01 orchestration，產物歸於 `data/stage/fetch/`。
- 清理階段沿用 I029-02 cleaned artifacts / report，清理 report 只作 diagnostics，不作 gate。
- 生成階段從 cleaned artifacts 產生候選 `catalog.db`，寫入 `data/stage/catalog-dev/catalog.db` 或同級候選 DB path，不 replace runtime `data/catalog.db`。
- DB 對比階段只比較候選 DB 與既有 `data/catalog.db`，輸出 diff report 到 `data/stage/diff/`。
- 編輯階段針對候選 DB 提供必要的 Catalog Dev 編輯入口或最小可驗證編輯流程；不把 I027-02 的完整 runtime DB 編輯 polish 合併進本 task。
- 發布階段備份既有 `data/catalog.db` 到 `data/stage/backup/`，再以候選 DB replace runtime DB，並輸出 publish report。
- 更新 IPC / types / log target / UI 文案，使命名與「生成候選 DB」「發布」語意一致；既有 transitional IPC 可保留相容，但 UI 與文檔以新流程為準。
- Catalog Dev log 能追蹤每段開始、完成、失敗、候選 DB path、diff summary、backup path 與 publish result。

Non-goals：

- 不重新設計 I030 catalog 多語 schema。
- 不新增大量翻譯或 catalog 內容。
- 不讓 Overlay / BD Manager 具備 pipeline shell / HTTP 能力。
- 不把清理 report 設為 blocking gate。
- 不要求本 task 完成 I027-02 的完整 DB 編輯體驗；只做發布前候選 DB workflow 所需的最小編輯能力。

## 驗證方式

- `npm.cmd run build`。
- Rust 變更執行 `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- 手動或 smoke 驗證 Catalog Dev 能依序執行 / 顯示：抓取、清理、生成候選 DB、DB 對比、編輯、發布。
- 驗證生成候選 DB 後，`data/catalog.db` 未被 replace。
- 驗證 DB 對比 report 的來源是候選 DB vs runtime DB。
- 驗證發布前建立 backup，發布後 runtime `data/catalog.db` 才被 replace。
- 驗證 `logs/catalog_dev.log` 可對照每個手動步驟與關鍵路徑。

## 成功標準

- Catalog Dev 的資料管理流程在 UI、IPC 命名、文檔語意上對齊六段式流程。
- 候選 DB 與 runtime DB 的 ownership 清楚，生成不 replace，發布才 replace。
- Diff、edit、publish 都以候選 DB 為中心，不再直接把 cleaned JSON 當 runtime catalog 來源。
- 發布流程可回退：每次 replace 前都有 backup report。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`
- `docs/sprints/Sprint 7/I027-04-catalog-dev-pipeline-workflow.md`
- `docs/USER_GUIDE.md`（如 Catalog Dev 維護者可見流程或文案改變）

## Dependencies

- I027-03 Catalog Dev 全 domain 瀏覽（新 schema）。
- I029-01 poe2db 抓取 orchestration。
- I029-02 Catalog JSON 清理。
- I029-03 Catalog DB 對比報告。
- I029-04 生成／發布 catalog.db。

## 實作要點

- 優先保持既有 runner 可用，再逐步改 UI / type / report 命名。
- 若 transitional IPC 名仍為 `import` / `diff`，task doc 執行結果需記錄哪些命名已改、哪些保留相容。
- Publish 前必須明確顯示 candidate DB path、runtime DB path 與 backup path。
- Diagnostic logging plan 需在 Step 4 execution plan 補入，並對應 `logs/catalog_dev.log`。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
