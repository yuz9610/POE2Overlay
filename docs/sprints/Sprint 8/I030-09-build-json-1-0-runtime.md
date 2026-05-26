# I030-09 Build JSON 1.0 runtime + migration

> **文檔目的**：本文件定義 I030-09 的 task scope、驗收方式與文檔同步要求。從 I030-07 的 schema contract 實作 Build JSON 1.0 的 runtime 讀取與 v2 → 1.0 migration。
> **不負責**：不負責 catalog locale schema 或讀取（屬 I030-02 / I030-04）；不負責 schema 定義（由 I030-07 完成）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-09 Build JSON 1.0 runtime + migration |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 8 |
| Status | Done |
| Dependencies | I030-07 |

## 需求

I030-07 已完成 Build JSON 1.0 schema 定義（`gemRefs` / `baseRefs` / `areaRef` / `mainSkillRefs`），但 runtime 仍只認 Legacy v2。本 task 讓 Overlay / BD Manager 能讀 1.0 build，並提供 v2 → 1.0 的 migration 路徑，使現有 `data/build/*.json` 能升級。

## Scope

- Rust `BuildInfo`（`src-tauri/src/build_data.rs`）擴充 1.0 欄位：`gemRefs[]`、`baseRefs[]`、`mainSkillRefs[]`、`extraHints[].areaRef`。
- TS Build types（`src/types.ts` `BuildInfo` / `BuildStage` / `BuildExtraHint` / `BuildGearPlan` / `BuildSkillLink`）擴充 1.0 欄位。
- `area_hints.rs` `BuildOverride` 對 `extraHints[].areaRef` 透過 catalog area lookup 解析到 `Client.txt` 區域名（複用 I030-02 catalog area identity）。
- Catalog lookup：1.0 build 讀取時，把 `gemRefs` / `baseRefs` 透過 catalog 解析顯示名（依 runtime locale，複用 I030-04 fallback chain）。
- v2 → 1.0 migration：BD Manager 提供升級入口（顯式按鈕 vs 讀檔時 lazy migrate，task doc Step 4 階段定）；migration 須處理 catalog lookup 失敗時的策略。
- Build JSON 1.0 範例：新增至少一份 1.0 `data/build/*.json` 範例供驗證。
- 更新 `docs/BUILD_JSON.md`（support status 表把 runtime 改為「已支援」）、`docs/CREATE_BUILD.md`、`docs/ARCHITECTURE.md`。

Non-goals：

- 不重新定義 schema（schema 已在 I030-07 鎖定）。
- 不做 catalog locale resolver（由 I030-04 提供，本 task 複用）。
- 不做 AI prompt 改 1.0 直出（draft-1 維持原樣；發布流程另行考慮）。
- 不做 Settings UI（依賴 I030-04 的 locale 下拉）。

## 驗證方式

- `npm.cmd run build`。
- `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- 手動：把現有一份 v2 build migrate 至 1.0，重新載入 Overlay，確認 Equipment / Skills / Area extraHints 卡片顯示與 v2 一致。
- 手動：新建一份純 1.0 build 載入 Overlay。
- 手動：catalog lookup 失敗情境（人造 `areaRef = "Unknown_Area"`），確認 fallback / warn 行為符合決策。

## 成功標準

- Overlay 能完整渲染 1.0 build 的 Equipment / Skills / Transition / Area extraHints 卡片。
- BD Manager 能 import 1.0 build、能對 v2 build 執行 migration 至 1.0。
- 現有 `data/build/*.json` 至少一份成功 migrate 到 1.0 並通過 smoke。
- BUILD_JSON.md § 支援狀態總表中 1.0 列從「runtime 待 I030-09」改為「已支援」。

## 需要同步哪些文檔

- `docs/BUILD_JSON.md`（support status 表更新）
- `docs/CREATE_BUILD.md`（1.0 入庫流程與發布段落）
- `docs/ARCHITECTURE.md`（Task ownership 表移除 I030-09 待辦註記）
- `docs/SPRINTS.md`（status 更新）

## Dependencies

- I030-07 Build JSON 1.0 schema contract（Done 2026-05-25）。

## 決策記錄

Step 4 階段確認：

- **runtime 不做 v2 → 1.0 lazy migrate**。Overlay 與 BD Manager 自此 **只接受 `schemaVersion: "1.0"`**；BD Manager 拒絕開啟任何 v2 檔並顯示錯誤訊息。
- **內建檔由 agent 一次性離線 migrate**：兩份 leveling guide（`ice-shot-snipe-ranger-leveling.json`、`twister-huntress-leveling.json`）透過 catalog 抽出的 slug 表批次轉換；`onboarding-sample.json` 改寫為 1.0 最小範例。轉換完成後 git diff 留檔。
- **catalog lookup 失敗策略**：fallback「顯示原始 ref」+「寫入 warn log」。具體：
  - `gemRefs` / `mainSkillRefs` 查不到 → UI 直接以 `slugToFallbackLabel`（slug 底線轉空白）顯示並標 `build-card__skill-missing` class；`appLog.warn`。
  - `baseRefs` 查不到 → BD Manager 在 GearPlanCard 顯示「未對應的 baseRef」摘要列；Overlay 裝備卡片改用首個能解析到的 base 名稱當標題，未能解析時顯示原始 ref。
  - `extraHints[].areaRef` 查不到 → 整條 hint 丟棄，`logs/overlay.log` `target=overlay-rust-hints` 寫入 `warn` 行。
- **`item_slug` 採 `category|item_slug` 複合鍵**：與 `catalog.db` `item_bases` 表完全一致（如 `Bows|Crude_Bow`），確保跨槽位唯一性。`BUILD_JSON.md` 隨之更新範例與註記。
- **`AreasCatalogSummary` 增加 `stableId`**：BD Manager 編輯時仍以本地化區域名互動，但 picker 透過 `bySlug.get(stable_id)` 反查並把 `areaRef` slug 寫回 JSON；未對應的輸入直接寫回 raw 字串並標 `notInCatalog` 警告。

## 成果

- Rust：`build_data.rs` `SUPPORTED_BUILD_SCHEMA_VERSION = "1.0"`；`BuildInfo.extra_hints[].area_ref` 取代 `name`；`build_draft.rs` 只認 `"draft-1"` 與 `"1.0"` 兩種 schemaVersion（其他一律 `Unsupported`）。
- Rust：`area_hints.rs` 新增 `area_ref_index_from_book`，`apply_build_override` 透過 stable id → 本地化區域名解析 `extraHints`，無法解析時 warn。
- Rust：`storage/catalog/sqlite/equipment_query.rs` 將 `item_bases_for_pool` 改為 `item_bases_for_slugs`，搭配 `ItemBaseRow.{item_slug, group_name, category}`；`item_mod_data.rs` `EquipmentRecommendation` 補上 `slot_label` / `group` / `category` / `missing_base_refs`，並由 `tier_label` 正規化 `prefix` / `suffix`。
- TS：`types.ts` 統一 1.0 schema；`schemaVersion: "1.0"` 為唯一支援版本；`GearCategoryCatalog.bases[]` 帶 `itemSlug` / `requirementLevel`；`AreaCatalogEntrySummary.stableId` 新增。
- TS：`utils/buildSchema.ts` 刪掉 `migrateBuildInfo`，改 `ensureSupportedBuild` 嚴格擋 `schemaVersion`；`useOverlayData` / `App.tsx` / BD `useBuildEditor` 全部換用新 API，遇到非 1.0 寫 `appLog.warn`。
- TS：`gemIndex` / `buildSkillLinks` / `buildTransition` 改以 slug 為主鍵；UI（`BuildSkillLinksList`、`BuildEquipmentCard`、BD `SkillLinkCard` / `GearPlanCard` / `BuildDetailForms`）統一改吃 `gemRefs` / `baseRefs` / `mainSkillRefs` / `areaRef`，並提供 missing fallback 與 BD 「未對應的 baseRef」摘要列。
- 資料：`data/build/ice-shot-snipe-ranger-leveling.json`、`twister-huntress-leveling.json` 已由 agent 透過 catalog 自動 migrate 至 1.0；`data/build/onboarding-sample.json` 改寫為 1.0 最小範例。
- 文檔：`docs/BUILD_JSON.md` 支援狀態總表將 1.0 改為「已支援」並標 Legacy v2 為「runtime 不再支援」；`docs/CREATE_BUILD.md` Draft/Published 表精簡為 Draft / 1.0；`docs/ARCHITECTURE.md` BD Manager / `useOverlayData` 段落改寫為 1.0-only。
- i18n：BD Manager 新增 `gear.cardSummaryMissing`（zh-TW / zh-CN / en）。
- 驗證：`npm.cmd run build`、`cargo clippy --no-deps --all-targets -- -D warnings`、`cargo test --no-fail-fast`、`npm.cmd run check:encoding` 全綠（cargo test 9 個全過，含 `build_data::tests::build_info_*_one_zero` 兩個 1.0 round-trip）。
