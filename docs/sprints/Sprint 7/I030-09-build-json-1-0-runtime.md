# I030-09 Build JSON 1.0 runtime + migration

> **文檔目的**：本文件定義 I030-09 的 task scope、驗收方式與文檔同步要求。從 I030-07 的 schema contract 實作 Build JSON 1.0 的 runtime 讀取與 v2 → 1.0 migration。
> **不負責**：不負責 catalog locale schema 或讀取（屬 I030-02 / I030-04）；不負責 schema 定義（由 I030-07 完成）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-09 Build JSON 1.0 runtime + migration |
| Parent item | I030 全鏈路多語言 |
| Sprint | Unscheduled |
| Status | Unscheduled |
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

待 Step 4 execution plan 階段填入：

- v2 → 1.0 採「讀檔時 lazy migrate（自動覆寫 JSON）」還是「BD Manager 顯式 Upgrade 按鈕（玩家點擊才寫）」？
- Catalog lookup 失敗時策略：skip / warn / 保留原 v2 name 作 alias？

## 成果

待 Step 4 / Step 5 回填。
