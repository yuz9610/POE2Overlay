# Sprint 7 Summary

## Sprint identity

| 欄位 | 內容 |
|------|------|
| Sprint | Sprint 7 |
| Goal | 完成 I030 多語言 foundation：定義全鏈路 locale 架構、catalog 多語 schema、Build JSON catalog reference schema；交付 catalog.db schemaVersion 3 + 三語 import + `data/stage/` 候選 DB 流程，讓 Overlay / BD Manager / Catalog Dev 三 app 以新 schema 讀取與顯示現有資料。 |
| Status | Done |

## Outcome summary

- I030 多語言全鏈路定案並落地：`docs/LOCALE_ARCHITECTURE.md` 為 SOT；catalog `schemaVersion 3` + `catalog_localized_text` 表三語入庫；Build JSON 1.0 (`gemRefs` / `baseRefs` / `areaRef` / `mainSkillRefs`) schema 已確定（runtime + migration 切到 I030-09）。
- 三 app 串接 catalog 多語讀取與 runtime locale 切換：Settings UI locale 下拉、`save_settings` 偵測、`apply_locale_change` chain（loader rebuild → `replace_with_build` → emit `locale-changed`）；4 輪 runtime 切換 smoke pass，無需重啟。
- Catalog Dev 改為六段式 pipeline（抓取 → 清理 → 生成候選 DB → DB 對比 → 編輯 → 發布）；候選 DB 落 `data/stage/catalog.db`，發布才備份並 replace runtime DB。
- poe2db pipeline 全鏈路就位：I029-01 抓取 orchestration、I029-02 清理、I029-03 對比、I029-04 DB 導入；I029 parent item 升 Done。
- `data/areas.json` 升 schemaVersion 2（ad-hoc-010）、`data/schemas/areasInfo.schema.json` 與三語 `areasInfo_zh-TW.json` 範例落地。

## Completed tasks

| Task | Result | Verification |
|------|--------|--------------|
| I030-01 | Locale 架構 SOT (`LOCALE_ARCHITECTURE.md`) + Client.txt alias / fallback / app responsibility 定案。 | Accept 2026-05-24（`e2ca24a`）。 |
| I030-02 | Catalog 多語 schema：areas/sections/maps/towns/rewards/hints/Client.txt aliases、skills/bases/modifiers stable id + localized fields + source metadata 定案。 | Accept 2026-05-24（`5a53319`）。 |
| I029-01 | poe2db 抓取 orchestration：PS1 流水線、`data/stage/fetch/`、Catalog Dev Pipeline Tab 選域 / Resume / discover 進度。 | Accept 2026-05-24（`49d5bd9`）。 |
| I029-02 | Catalog JSON 清理：staging → cleaned records + validation summary；Pipeline Tab 局部 process；新流程下清理不作 gate。 | Accept 2026-05-22（`edb0bd0`）。 |
| I029-03 | Catalog DB 對比報告：candidate vs runtime `catalog.db`；Catalog Dev Diff Tab。 | Accept 2026-05-24（`b2d2510`）。 |
| I029-04 | 生成 / 發布 catalog.db：staging JSON → candidate DB；發布前自動備份；schemaVersion 3 + `catalog_localized_text`。 | Accept 2026-05-24（`0654e22`）。 |
| I027-03 | Catalog Dev 全 domain 瀏覽（areas/skills/item-bases/modifiers）新 schema 端到端。 | Conditional Accept 2026-05-24（`c753e76`）— areas/zh-TW 端到端 Pass，其他 3 domain × 3 locale 後續觸發再驗。 |
| I027-04 | Catalog Dev 六段式資料流程；candidate DB 於 `data/stage/catalog.db`；發布備份 + replace runtime DB。 | Accept 2026-05-25（`3d551e4`，commit subject 非標準，見 Workflow review）。 |
| ad-hoc-010 | `data/areas.json` v2 schema + poe2db catalog id + `areasInfo.schema.json` + 三語 `areasInfo_{locale}.json` 範例。 | Done 2026-05-24（併入 `c753e76`，無獨立 Accept commit）。 |
| ad-hoc-011 | catalog import 全語系（zh-TW/zh-CN/en blocking）+ schemaVersion 3 + `catalog_localized_text`。 | Done 2026-05-24（併入 `c753e76`，無獨立 Accept commit）。 |
| ad-hoc-012 | 強制導入 fallback（`sourceLocale → zh-TW → 任一`）+ `awaiting-db-reimport` 階段 + orphan auto-resume + 清理清空按鏈。 | Conditional Accept 2026-05-24（併入 `c753e76`）— CLI force fallback Pass；UI 三路徑後續觸發再驗。 |
| I030-07 | Build JSON 1.0 schema：`gemRefs` / `baseRefs` / `areaRef` / `mainSkillRefs` / `schemaVersion "1.0"`；v2 Legacy；draft-1 獨立類別；runtime + migration split → I030-09。 | Accept 2026-05-25（`acc7df3`）；task doc encoding 修復 `22f48dc`；SOT (BUILD_JSON / CREATE_BUILD / ARCHITECTURE) 內容正確。 |
| I030-04 | 三 app catalog locale 讀取 + Settings UI locale 下拉 + `save_settings` 偵測 + `apply_locale_change`（loader rebuild → `replace_with_build` → emit `locale-changed`）；4 輪 runtime 切換 smoke pass。BD Manager `load_gear_catalog` / `load_modifier_families` 仍走 legacy JSON path（保留給後續 task）。 | Accept 2026-05-25（`514f3b0`）。 |

## Incomplete / moved / blocked tasks

- **I030-03 `existing-data-migration`**：Step 3 規劃時建立 task doc（`ae8f1e1`），mid-sprint rescope 後**檔案被刪除**；scope 由 I030-04（catalog 顯示）+ I030-09（Build JSON 1.0 runtime + v2→1.0 migration）分擔。`SPRINTS.md` 已移除 I030-03 條目。
- **I030-05 Build 顯示多語**：Deferred；catalog 顯示由 I030-04 覆蓋、Build JSON 1.0 runtime 待 I030-09。
- **I030-08 UI chrome i18n**：Unscheduled；UI i18n framework / resource 結構待後續 sprint。
- **I030-09 Build JSON 1.0 runtime + migration**：Unscheduled；從 I030-07 schema contract 實作。

## Major decisions

- Locale 架構 SOT 落在 `docs/LOCALE_ARCHITECTURE.md`；fallback 鏈 `requested → zh-TW → zh-CN → en`。
- Catalog DB schemaVersion 3 + `catalog_localized_text`；三語 import blocking、缺一語系穿過 force fallback 階段。
- Catalog Dev 改六段式：候選 DB 落 `data/stage/catalog.db`，發布才備份 + replace runtime DB；不再 in-place 寫 runtime。
- Build JSON v2 → 1.0 為 breaking change；v2 留 Legacy；runtime 切到 I030-09。
- 三 app 切 locale 不需重啟：`apply_locale_change` 鏈做 loader rebuild + `replace_with_build` + emit `locale-changed`。
- BD Manager `load_gear_catalog` / `load_modifier_families` legacy JSON path 留給後續 task 切換 catalog.db。

## Docs sync summary

- 新增：`docs/LOCALE_ARCHITECTURE.md`（I030-01）、`data/schemas/areasInfo.schema.json`、`data/areasInfo_zh-TW.json`（ad-hoc-010）。
- 更新：`docs/ARCHITECTURE.md`（各 task 多次寫入；含 IPC `locale-changed` event、Task ownership 表）、`docs/USER_GUIDE.md`（catalog locale 下拉、BD Manager 限制）、`docs/BUILD_JSON.md`（1.0 schema + Legacy v2 區段）、`docs/CREATE_BUILD.md`（Draft / Legacy / Published 1.0 流程）、`docs/AREAS_JSON.md`（v2 schema + catalog id）、`docs/SPRINTS.md`（mid-sprint 多次同步）。

## Verification summary

- 自動命令：
  - `npm run check:encoding` ✅ Pass（362 files）。
  - `npm run check:format` ✅ Pass（Blocker B 已修：`src-tauri/src/bd_catalog.rs` cargo fmt，commit `22f48dc`）。
- I030-04 runtime smoke：4 輪 locale 切換（zh-TW → en → zh-CN → zh-TW），log 對齊 `AppSettings.locale changed`、`apply_locale_change`、`localized_area_value fallback`，無需重啟。
- Sprint close 前修正：
  - **Blocker A**：I030-07 task doc 被 `acc7df3` 寫成 ASCII `?` 替代中文，SOT 未受影響；以原始決策重建中文章節，commit `22f48dc`。
  - **Blocker B**：`bd_catalog.rs` 在 I030-04 加 import 後遗漏 cargo fmt；併入 `22f48dc`。
- 手動驗收：I029-04 / I027-03 / ad-hoc-012 屬 Conditional Accept，後續觸發場景仍需收 feedback。

## Next sprint handoff

- **I030-09 Build JSON 1.0 runtime + migration**（Planning Pool ready）— I030-07 schema 已 Done，可獨立排 sprint；需於 task doc 決定 v2→1.0 為 lazy migrate 或 BD Manager Upgrade 按鏈。
- **I004-01 `passives[]` v1 schema 決策**（Planning Pool ready）— 無硬依賴。
- **I031-01 Act／地圖計時語意與儲存 schema**（Planning Pool ready）— BRAINSTORM 已定案。
- **I027-02 Catalog Dev DB 編輯**（Blocked / Waiting）— 建議 I027-03 全 domain × 全 locale 觸發驗證後再排。
- **I030-08 UI chrome i18n**（Blocked / Waiting）— 等 UI i18n framework 設計。
- **ad-hoc-005 Alt 互動**（Deferred）— 待玩家 feedback。

（僅列 `SPRINTS.md` Task List 中存在的 ID；不發明新 task ID。）

## SPRINTS.md status and ordering writeback

- **Current Snapshot**
  - `Current Sprint` → 收尾（下個 sprint 未規劃）。
  - `Last completed sprint` → `Sprint 7 — summary`。
  - `In-progress tasks` → `—`。
  - `Active parent items` → `I027（Started）、I030（Started）、I032（Started）`（I029 已升 Done）。
  - `Deferred / waiting` → 沿用 `ad-hoc-005、I030-05、I030-08、I032-03`。
- **Parent item status writeback**：I029 Done（mid-sprint 已寫入）；I027 / I030 / I032 維持 Started。
- **Task List status / sprint 欄位**：全部 Sprint 7 task 已標 Done / Conditional Accept；無變更需求。
- **Above The Line Items 排序**（Started → Unscheduled → Deferred → Done）：
  `I027、I030、I032、I004、I031、I011、I012、I013、I029、I002、I026、I001、I008、I010、I009`
  （原位置 I029 在 Started 後面；本次后移至 Done 區）。
- **Task List 排序**：同 parent item 連續排，順序與 Above The Line Items 對齊。
- **Sprint History**：將 `### Sprint 7` 區塊移入 `## Sprint History`，並附 `驗收報告：[Sprint 7 SUMMARY.md](./sprints/Sprint%207/SUMMARY.md)`。

## Workflow / project / docs review

| Area | Finding | Classification | Follow-up |
|------|---------|----------------|-----------|
| Workflow | (a) `3d551e4 Accept I027-04` subject 不符 `PROJECT_WORKFLOW.md § Commit Message`。(b) `f3659c5 sprint 7 update` subject 無 Step/ID。(c) 2 個 `Workflow Step 3 Plan Sprint 7`（re-plan 過程）。(d) ad-hoc-010/011/012 bundled 進 `c753e76`，無獨立 Accept commit。(e) I030-04 commit 前未跑 `cargo fmt`；I030-07 Accept commit 寫入時中文變 ASCII `?`— 均於 Step 6 中修復。 | Minor cleanup | 下 sprint commit hygiene 提醒：每個 Accept commit 前 run `npm run check:format`，並 `git show <hash>:<task-doc>` 驗 byte。 |
| Project structure | catalog.db schemaVersion 3、`data/stage/` pipeline、Build JSON 1.0 schema 定案；BD Manager `load_gear_catalog` / `load_modifier_families` 仍 legacy JSON path（trace log 標註）。 | No action | I030-09 / 後續 task 處理。 |
| Docs architecture | SOT 規則守得住；原 I030-07 task doc 內文被破壞（中文 → `?`），已以 `22f48dc` 重建；SOT (BUILD_JSON / CREATE_BUILD / ARCHITECTURE) 未受影響。 | Minor cleanup | 已修。 |
| Agent entrypoints | 新增 `CLAUDE.md`（`68870dd`）與 `AGENTS.md` / `.cursor/rules/*` / `AI_AGENT_SETUP.md` 同步 workflow 五硬規則。 | No action | 無。 |

## Process notes

- Sprint 7 是迄今交付量最大的 sprint（13 task + 1 split）。建議下個 sprint 將 task 分批排（≤ 6）以降低 mid-sprint rescope 機率。
- Mid-sprint rescope 狀況：I030-03 → I030-04 + I030-09、I027-03 bundle ad-hoc-010/011/012、I027-04 commit subject 漏前綴、I030-04 commit 前未跑 `cargo fmt`、I030-07 task doc 編碼破壞—顯示每個 Accept commit 前應該至少 run 一次 `npm run check:format` 並用 `git show <hash>:<task-doc>` 驗 byte hash，避免 sprint close 才發現。
- I030-09 於 Planning Pool，可作下 sprint 主軸之一（與 I004-01 / I031-01 並行考慮）。
