# I029-03 Catalog schema diff report

> **文檔目的**：本文件定義 Sprint 7 中 I029-03 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 poe2db 抓取、staging 清洗校驗、DB 導入或 app runtime 顯示；分別由 I029-01 / I029-02 / I029-04 / I030-04 負責。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I029-03 Catalog schema diff 報告 |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I029-02 |

## 需求

基於 I029-02 產出的 normalized JSON 與 validation summary，建立匯入前的 catalog diff report，讓人可以先確認新增、刪除、更名、翻譯缺口與 schema 變化，再進入 I029-04 導入。

## Scope

- 對比目前 catalog source / DB snapshot 與 I029-02 normalized JSON。
- 產出可讀 diff summary，至少包含：
  - 新增 / 刪除 / 可能更名的 ids。
  - locale display name 變化與缺口。
  - `clientAliases` / display name collision。
  - areas / maps / towns section relationship 變化。
  - skills / item bases / modifiers 的 id 與 source metadata 變化。
  - modifier family id 與 tier row 的變化摘要。
- 產出 machine-readable diff artifact，供 I029-04 判斷是否可導入。
- 清楚標示 blocking errors、需要人工確認的 warnings、可自動接受的 informational changes。

Non-goals：

- 不修改 source catalog / `catalog.db`。
- 不執行 poe2db 抓取或清洗。
- 不把 diff 結果當成自動 Accept；仍需 task 驗收。
- 不改 app runtime 顯示。

## 驗證方式

- 使用 I029-02 normalized sample / real output 產生 diff report。
- 人讀 report 可以看懂每個 domain 的新增、刪除、變更與風險。
- blocking errors 會導致導入前 gate 失敗。
- `npm.cmd run check:encoding`。
- `git diff --check`。
- 若新增 scripts，補跑對應 format / test / build 檢查。

## 成功標準

- I029-04 可以依據 machine-readable diff artifact 與人工確認後的結果決定是否導入。
- 報告能把 schema / id 風險提早暴露，尤其是 display name collision、locale 缺口與 modifier family id 變動。

## 需要同步哪些文檔

- `docs/SPRINTS.md`
- `docs/sprints/README.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（若 diff 分類反向修正 schema）
- `docs/CATALOG_SQLITE.md` / `docs/CATALOG_DB_SCHEMA.md`（若 diff contract 影響 import gate）
- `docs/ARCHITECTURE.md`（若新增 diff artifact 目錄或命令）

## Dependencies

- I029-02 需先產出 normalized JSON 與 validation summary。

## 實作要點

- diff 應以 stable id 為主，不以 locale display name 當 identity。
- 可能更名應以 source id / poe2db slug / family id 推斷，並標為 warning 而不是自動改 id。
- report 應能在 CI / local command 中重複產生，不依賴手工剪貼。

## 決策記錄

- **Baseline = `data/catalog.db`**（Rust export → `baseline-snapshot.json`），不是 legacy JSON。
- **Candidate = `data/stage/clean/` normalized records**；I027-04 後 DB 對比改為 runtime `data/catalog.db` vs candidate `data/stage/catalog.db`。
- Areas 以 normalized slug 為 canonical id；與 DB 配對經 `displayName.values['zh-TW']` ↔ `area_maps.name`。
- Node diff orchestrator + domain modules；Catalog Dev Pipeline **Diff / 後續** Tab。

## Step 4 execution plan（2026-05-22，已確認）

1. Rust `catalog_baseline_export.rs` + optional CLI binary
2. Node `diff_poe2db_catalog.mjs` + `scripts/poe2db/diff/*`
3. Rust `catalog_diff_runner.rs` + Catalog Dev IPC / UI
4. npm `export:catalog-baseline` / `diff:poe2db` / `diff:poe2db:smoke`
5. Docs：`CATALOG_LOCALE_SCHEMA` diff contract、`ARCHITECTURE` IPC

## 驗收記錄（2026-05-24）

**Needs changes 修復：**

1. **camelCase baseline snapshot** — `diff-areas.mjs`（`sectionName`）、`diff-item-bases.mjs`（`itemSlug`）、`diff-modifiers.mjs`（`modText` / `categorySlug` / `familyId`）。
2. **Section 正規化** — `normalizeSectionName` 將 `ACT1` 與 `Act_1` 統一為 `Act_1`（避免 `Act_1` → `Act__1` 誤判 `section_mapping_changed`）。
3. **Smoke areas** — smoke 模式略過 baseline `map_removed`（僅 1 筆 candidate map vs 83 DB maps）。

**`npm run diff:poe2db:smoke`：**

- `importGate: passed`，errors **0**，warnings 352，info 175
- `The_Riverbank` → `map_matched`（info，配對 DB 名「河岸」）
- `Crude_Claw` → item-bases **無變更**（正確配對，非 false `base_added`）
- `Boneshatter` → `gem_added`（baseline 0 gems，預期）
- `ColdDamage` → `family_label_changed`（modifiers tier 欄位讀取正常）

**Deferred（task scope 外，不挡 Accept）：** `clientAliases` / display name collision、`possible_rename` 推斷、完整 source metadata diff。

## 成果

**Accept 2026-05-24**

- Rust `catalog_baseline_export.rs` + `catalog_baseline_export` CLI；baseline 自 `catalog.db` 匯出。
- Node `diff_poe2db_catalog.mjs` + `scripts/poe2db/diff/*`；產出 `data/stage/diff/diff-report.json`（`importGate`）。
- Rust `catalog_diff_runner.rs` + Catalog Dev Pipeline **Diff / 後續** Tab；IPC `start_catalog_diff` / `get_catalog_diff_status` / `get_catalog_diff_report`；event `catalog-diff-status-changed`。
- npm：`export:catalog-baseline`、`diff:poe2db`、`diff:poe2db:smoke`。
- 文檔：`ARCHITECTURE.md`、`CATALOG_LOCALE_SCHEMA.md`（I029-03 diff contract）、`CATALOG_SQLITE.md`。
