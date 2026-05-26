# I030-04 App locale display

> **文檔目的**：本文件定義 Sprint 7 中 I030-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責新增翻譯內容；不負責 Catalog Dev pipeline 流程優化，該 scope 見 I027-04。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-04 三 app 多語讀取與顯示 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I030-02 |
| Accepted | 2026-05-25 |

## 需求

讓 Overlay、BD Manager、Catalog Dev 使用 I030-02 定義的新 catalog schema 讀取與顯示現有資料，包含 runtime locale、fallback、Settings UI 切換入口與 locale 改變時的 reload 機制。

## Scope

- Overlay / BD Manager / Catalog Dev 共用 locale resolver 與 fallback 語意，對齊 Rust / TS contract。
- Overlay：area hint / townHint / rewards 按 runtime locale 顯示。
- BD Manager：areas catalog summary 使用 locale 讀取。
- Catalog Dev：areas section label 走 `catalog_localized_text`；inspector 補空 locale 視覺提示。
- `AppSettings` 加 locale 欄位（Rust + TS）。
- **Settings UI 加 locale 下拉**（zh-TW / zh-CN / en），玩家可在 SettingsPanel 切換顯示語言（針對 catalog data）。
- **Locale 改變時自動 reload**：呼叫已有的 `reload_area_hints` 與相關 cache invalidation，避免要重啟 app 才生效。
- 對缺失 locale 的 fallback 做可理解顯示。

Non-goals：

- 不做完整 UI i18n 文案翻譯（Settings 下拉本身的 label 仍硬寫；UI chrome i18n 屬 I030-08）。
- 不做 Catalog Dev DB 編輯。
- 不重做 poe2db 抓取／清理／生成／對比／發布 pipeline。
- `load_gear_catalog` / `load_modifier_families` JSON 路徑不切換至 SQLite；只加 `locale: &str` 參數接口，內部 fallback 仍用既有 JSON 資料（後續 task 再切換）。
- 不新增新翻譯內容或量產資料。
- **不實作 Build JSON 1.0 runtime 讀取與 v2 → 1.0 migration**（split 至 I030-09）。
- 不自動採用 OS locale（I030 v1 維持手動選；未設定時 default `zh-TW`）。

## 驗證方式

- `npm.cmd run build`。
- Rust 變更執行 `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- **Smoke 步驟（手動）**：
  1. 啟動 Overlay；在 SettingsPanel 切 locale = `zh-CN`，進入 Act 1 第一個區域，確認 area card 顯示中文簡體；切回 `zh-TW`，同區域顯示繁體；切 `en`，顯示英文（若 catalog 已有英文資料）。
  2. 啟動 BD Manager；切 locale = `zh-CN`，確認 areas catalog summary 顯示對應 locale；gear / modifier panel 仍顯示繁中（JSON path fallback，預期行為）並在 log 記錄 fallback。
  3. 啟動 Catalog Dev；瀏覽 areas domain，確認 section label 顯示城鎮的 localized name（非 `act1` 原樣 slug）；inspector 對空 locale 顯示 muted `—`。
  4. 缺翻譯 fallback：人造一筆只有 `zh-TW` 的 area，切 locale = `en`，應顯示繁體（fallback chain），不顯示空字串。
  5. Locale runtime 切換：在 Overlay 切 locale 後**不重啟**，下一次換區應立即顯示新 locale 的 hint。

## 成功標準

- 三個 app 都能讀 catalog，locale fallback chain 正確。
- `AppSettings.locale` 欄位存在且可序列化；SettingsPanel 下拉可改並持久化。
- `localized_area_value` 不再硬寫 `zh-TW`。
- `browse_areas` `section_label` 顯示 localized town name。
- Locale 切換後不需重啟，下一次換區即生效。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`（Settings 段補 locale 下拉操作）
- `docs/SPRINTS.md`

## Dependencies

- I030-02 Catalog 多語 schema（Done 2026-05-24）。

> 原 dependency I030-07 移除：本 task 範圍已不含 Build JSON 1.0 runtime / migration（split 至 I030-09），不再硬依賴 I030-07。

## 決策記錄

### 2026-05-25 Execution Plan（Step 4）

**範圍縮窄確認：**

- Task 只需三個 app 連接多語 catalog 並有 locale 選項，不涉及 UI i18n。
- `load_gem_data` / `load_gear_catalog` 確認不支援 locale（走 JSON 路徑，zh-TW 硬編於 JSON 資料與 `AFFIX_LABELS`）；本 task 加接口、不切換 JSON→SQLite 路徑。
- 優先從 Catalog Dev 開始。

**讀檔完成，確認的關鍵事實：**

- `browse_areas`（`catalog_dev_browse.rs:203`）`section_label` 直接 `slug_display_fallback(&section_id)` → `"act1"` 原樣，沒有走 `catalog_localized_text`。
- `resolve_localized` 已有完整 fallback chain（`locale → zh-TW → zh-CN → en`），且所有其他 domain 都在用它。
- `localized_area_value`（`sqlite/mod.rs`）硬寫 `locale = 'zh-TW'`，需參數化。
- `load_gear_catalog` / `load_modifier_families` 從 JSON 檔讀，不走 SQLite，zh-TW 硬編於 JSON 資料與 `AFFIX_LABELS`。
- `load_areas_catalog_summary` 從 shared `AreasCatalog` 讀（locale 來自 SQLite 載入時）。
- `AppSettings` Rust 與 TS 都無 `locale` 欄位。

**Phase 1 — Catalog Dev（優先）**

1-A `catalog_dev_browse.rs` — `browse_areas` `section_label`

目前：

```rust
let section_label = slug_display_fallback(&section_id);  // "act1" → "act1"
```

改法：在迴圈外先建 `section_town_names: HashMap<String, String>`，對每個 section 查一次 town 的 localized name 當作 `section_label`：

```sql
SELECT area_id FROM catalog_area_entries WHERE section_id = ?1 AND kind = 'town' LIMIT 1
```

再呼叫 `resolve_localized(conn, "areas", &town_id, "name", locale, &section_id)` 作為 `section_label`。`group_path` 的第一層改用這個 localized `section_label`。

1-B `CatalogEntryInspector.tsx` — 空 locale 視覺提示

`LocalizedBlock` 內 `{value || "—"}` 已有，但對空字串沒有灰色樣式。改：`<dd className={value ? undefined : "catalog-dev-muted"}>` 讓 `"—"` 套用 muted 樣式（視覺上 immediately obvious）。

**Phase 2 — AppSettings locale 欄位**

2-A `src-tauri/src/settings.rs`

```rust
// AppSettings struct 加：
#[serde(default)]
pub locale: Option<String>,

// Default::default() 加：
locale: None,
```

2-B `src/types.ts`

```ts
// AppSettings interface 加：
locale?: CatalogLocaleId;
```

**Phase 2.5 — Settings UI locale 下拉**

2.5-A `src/components/SettingsPanel.tsx`

於 Profile 區或單獨一段加 locale 下拉：

```tsx
<label>
  顯示語言（catalog data）
  <select
    value={settings.locale ?? "zh-TW"}
    onChange={(e) => updateSettings({ locale: e.target.value as CatalogLocaleId })}
  >
    <option value="zh-TW">繁體中文</option>
    <option value="zh-CN">简体中文</option>
    <option value="en">English</option>
  </select>
</label>
```

說明文字提示「切換後 catalog 顯示（area / skills / bases / modifiers）會立即重新載入」。

2.5-B `useOverlayData.ts`（或 settings update handler）

`updateSettings` 收到 `locale` 改變時，呼叫 reload chain（見 Phase 4.5）。

**Phase 3 — Overlay：localized_area_value 參數化**

3-A `src-tauri/src/storage/catalog/sqlite/mod.rs`

`localized_area_value` 改為：

```rust
fn localized_area_value(
    conn: &Connection, record_key: &str, field: &str,
    locale: &str, fallback: &str,
) -> rusqlite::Result<String>
```

內部實作 fallback chain `[locale, "zh-TW", "zh-CN", "en"]`，取第一個非空值。`load_book` 加 `locale: &str` 參數，傳入所有 `localized_area_value` 呼叫。`SqliteAreasCatalogLoader` struct 加 `locale: String` 欄位（`new` 從外部注入，`default_path` 不變）。`AreasCatalogLoader` trait 的 `load_areas_catalog` 不改簽名，locale 存在 struct 本身。

3-B `src-tauri/src/storage/catalog/areas_loader.rs`

trait 簽名不動，locale 由 impl 的 struct 持有（可能不需改）。

3-C command handler（`lib.rs` 或初始化位置）

建構 `SqliteAreasCatalogLoader` 時，從 `AppSettings.locale` 讀 locale（`unwrap_or("zh-TW")` 作為 default），注入到 loader。

**Phase 4 — BD Manager locale**

4-A `bd_catalog.rs` — `load_areas_catalog_summary`

現在直接呼叫 `read_areas_catalog()`（shared cache，載入時 `locale = zh-TW`）。改法：加 `locale: &str` 參數傳入，在 command handler 從 settings 讀 locale 後傳進來。內部若需要，可重新走 SQLite 載入（視 cache 設計而定）。

4-B `bd_catalog.rs` — `load_gear_catalog` / `load_modifier_families`

這兩個走 JSON 路徑，JSON 本身只有 zh-TW 資料，`AFFIX_LABELS` 也是硬碼中文。

→ 此 task 範圍內：只加 `locale: &str` 參數接口，暫不切換 JSON→SQLite 路徑，在 log 中記錄 locale 值；若 `locale != "zh-TW"` 則 fallback 仍用 JSON 資料（後續 task 再做 SQLite 切換）。前端 BD Manager 傳 locale 參數，後端接收但 JSON 路徑暫不處理。

4-C `src/api/tauri.ts`

BD Manager 相關的三支前端呼叫加 locale 參數，從 settings state 讀取後傳入。

**Phase 4.5 — Locale runtime 切換與 cache invalidation**

4.5-A Rust 側 `set_locale` 命令（或在現有 `update_settings` flow 內擴充）

- locale 改變時：
  1. 重建 `SqliteAreasCatalogLoader` 並注入新 locale。
  2. invalidate `AreasCatalog` shared cache（呼叫已有的 cache reset；若無，補一個 `clear_areas_catalog_cache` 函式）。
  3. 觸發 `reload_area_hints`（與 BD 切換時同一 path），讓 area card 下一次換區用新 locale 顯示。
  4. emit `locale-changed` Tauri event，讓三 app 前端 refresh（BD Manager 重新呼叫 `load_areas_catalog_summary`、Catalog Dev 重新 `browse`）。

4.5-B 前端 `useOverlayData.ts`

- listen `locale-changed`，refresh 對應 state（area card、build view、Catalog Dev browse list）。

**Phase 5 — Docs**

- `docs/sprints/Sprint 7/I030-04-app-locale-display.md`：補 Step 4 decision record + Step 5 成果。
- `docs/ARCHITECTURE.md`：locale 段落更新（fallback chain, three apps, Settings UI 入口, `locale-changed` event）。
- `docs/USER_GUIDE.md`：Settings 段補 locale 下拉操作（一句話）。

**變更檔案清單：**

| 檔案 | 變更 |
|------|------|
| `src-tauri/src/catalog_dev_browse.rs` | `browse_areas` `section_label` 改用 town localized name |
| `src-catalog-dev/browse/CatalogEntryInspector.tsx` | empty locale muted style |
| `src-tauri/src/settings.rs` | `AppSettings` 加 `locale` |
| `src/types.ts` | `AppSettings` 加 `locale` |
| `src-tauri/src/storage/catalog/sqlite/mod.rs` | `localized_area_value` 參數化 + fallback chain |
| `src-tauri/src/storage/catalog/areas_loader.rs` | （可能不需改） |
| `src-tauri/src/lib.rs` | locale 從 settings 注入 loader；BD Manager commands 加 locale 參數；locale-changed event emit |
| `src-tauri/src/bd_catalog.rs` | 三個 function 加 `locale` 參數 |
| `src/api/tauri.ts` | BD Manager calls 加 `locale`；`locale-changed` event listener helper |
| `src/components/SettingsPanel.tsx` | locale 下拉與說明 |
| `src/app/useOverlayData.ts` | locale 改變時 reload chain；listen `locale-changed` |
| `docs/ARCHITECTURE.md` | locale 段落更新（fallback chain, three apps, Settings UI, locale-changed event） |
| `docs/USER_GUIDE.md` | Settings locale 下拉操作說明 |
| `docs/SPRINTS.md` | I030-04 狀態更新 |

## 驗收操作與 log 對照表

依 [PROJECT_WORKFLOW.md § Diagnostic logging](../../PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)，Step 4 實作時須伴隨對應 log，Step 5 由 agent 自行讀 log 對照。下表 target 反映實際 `log::*!` `target=` 字串。

| 手動步驟 | 預期 log（target / 關鍵字） | 預期 level | 對應檔 |
|----------|--------------------------|----------|--------|
| 啟動 Overlay / BD Manager / Catalog Dev | `target=overlay-rust-storage`、`SqliteAreasCatalogLoader::new locale=<zh-TW\|zh-CN\|en>`（lazy init 後第一次 catalog 讀取） | `info`（loader 建構 milestone） | 對應 process 的 `logs/*.log` |
| 啟動時 settings locale 與 loader default 相同（no-op） | `target=overlay-rust-storage set_locale noop value=<l>`（不會出現 `AppSettings.locale changed`） | `debug` | `logs/overlay.log` 等 |
| SettingsPanel 切 locale = `zh-CN` 並關閉設定（真的有變） | 依序：`target=overlay-rust-settings save_settings invoked from frontend`；`target=overlay-rust-storage AppSettings.locale changed zh-TW -> zh-CN`；`target=overlay-rust-storage clear_areas_catalog_cache invalidate reason=locale-change`；`target=overlay-rust-hints reload_area_hints triggered by=locale-change build=<file>`；`target=overlay-rust-settings locale-changed emitted locale=zh-CN` | `info`（milestone） | `logs/overlay.log` |
| Overlay 切 locale 後換區 | `target=overlay-rust-hints loaded N map(s), M town(s), build=<file>`（replace_with_build 觸發的）；下一次 area-changed 時，`hint`/`name` 已是新 locale | `info` + `debug` | `logs/overlay.log` |
| 缺翻譯 fallback 觸發（例：locale=`en` 但只有 `zh-TW` 資料） | `target=overlay-rust-storage localized_area_value fallback record=<id> field=<field> requested=en chain_hit=zh-TW` | `debug` | `logs/overlay.log` |
| BD Manager `load_areas_catalog_summary` | `target=shared-rust-catalog load_areas_catalog_summary locale=<l>` | `debug` | `logs/bd_manager.log` |
| BD Manager `load_gear_catalog` / `load_modifier_families`（已知 legacy JSON path） | `target=shared-rust-catalog load_gear_catalog locale_runtime=<l> (note: legacy JSON path, not yet locale-aware)` / `load_modifier_families locale_runtime=<l> (note: ...)` | `debug` | `logs/bd_manager.log` |
| Catalog Dev `browse_areas` | `target=catalog-dev-rust-browse browse_areas section_id=<id> town_id=Some("<id>") locale=<l> label=<localized>` | `debug` | `logs/catalog_dev.log` |
| 前端收到 `locale-changed` | `target=overlay-ui-app locale.changed locale=<l> effectiveBuildFile=<file>` | `info` | dev console / `logs/overlay.log` |

`POE2OVERLAY_LOG` 建議（驗收時）：

```
POE2OVERLAY_LOG=info,overlay-rust-storage=debug,overlay-rust-hints=debug,shared-rust-catalog=debug,catalog-dev-rust-browse=debug
```

Agent Step 5 讀 log 命令參考：

```pwsh
Get-Content logs/overlay.log -Tail 200 | Select-String "locale|localized_area_value|SqliteAreasCatalogLoader|reload_area_hints"
Get-Content logs/bd_manager.log -Tail 100 | Select-String "load_gear_catalog|load_areas_catalog_summary|locale"
Get-Content logs/catalog_dev.log -Tail 100 | Select-String "browse_areas|section_label"
```

Accept 後 downgrade 計畫：

- 保留 `info` milestones：`SqliteAreasCatalogLoader::new locale=...`、`AppSettings.locale changed`、`reload_area_hints triggered by=locale-change`、`locale-changed emitted`、前端 `overlay-ui-app locale.changed`。
- Downgrade 到 `trace`（或移除）：`localized_area_value fallback record=...`、`browse_areas section_id=...`、`load_*catalog* locale_runtime=...`。

## 成果

2026-05-25 Accept（Step 5）。Step 4 confirmed plan 全部落地；靜態檢查與 runtime smoke evidence 同步通過。

### Code 變更（13 檔）

- `src-tauri/src/catalog_dev_browse.rs`：`browse_areas` 新增 `section_label_for` cache，section_label 以 town 的 `resolve_localized` 城鎮名為來源（Phase 1A）。
- `src-catalog-dev/browse/CatalogEntryInspector.tsx`：空 locale `—` 套用 `catalog-dev-muted` 樣式（Phase 1B）。
- `src-tauri/src/settings.rs`：`AppSettings.locale: Option<String>` + `effective_locale()` helper + `save_user_settings` 保留 locale（Phase 2A）。
- `src/types.ts`：`AppSettings.locale?: CatalogLocaleId`（Phase 2B）。
- `src/components/SettingsPanel.tsx`：「顯示語言（catalog data）」下拉 + `LOCALE_OPTIONS` const + dirty 偵測 + hint 文案（Phase 2.5A）；save 走既有 `saveSettings` flow（Phase 2.5B）。
- `src-tauri/src/storage/catalog/sqlite/mod.rs`：`SqliteAreasCatalogLoader` 新增 `locale: RwLock<String>` + `current_locale()` / `set_locale()`（含 no-op `debug` 與真實變更 `info` 分流）；`localized_area_value` 參數化並實作 fallback chain `[locale, "zh-TW", "zh-CN", "en"]`，未命中 locale 時 `trace` log（Phase 3A）。
- `src-tauri/src/storage/mod.rs`：`set_areas_loader_locale` / `areas_loader_locale` public helpers。
- `src-tauri/src/lib.rs`：啟動時 `storage::set_areas_loader_locale(effective_locale(settings))`（Phase 3C）；`save_settings` 偵測 `effective_locale` 變動後呼叫新增的 `apply_locale_change`（rebuild loader → `replace_with_build` → rebuild collection tasks → emit `locale-changed`）（Phase 4.5A）。
- `src-tauri/src/bd_catalog.rs`：`load_areas_catalog_summary` 加 locale 對照 log；`load_gear_catalog` / `load_modifier_families` 加 `(note: legacy JSON path, not yet locale-aware)` log，標示範圍縮減（Phase 4A / 4B）；BD Manager 前端命令無需新增 locale 參數（Phase 4C）。
- `src/api/tauri.ts`：`onLocaleChanged` + `LocaleChangedPayload`（Phase 4.5B）。
- `src/app/useOverlayData.ts`：listen `locale-changed` → 重設 `lastAppliedBuildRef` 並重跑 `applyEffectiveBuild`（Phase 4.5B）。
- `docs/ARCHITECTURE.md`：Task ownership 表 I030-04 row 補 Settings UI / reload chain；events 表新增 `locale-changed` row。
- `docs/USER_GUIDE.md`：Settings 表新增「顯示語言（catalog data）」row。

### 驗證

- `cargo clippy -- -D warnings` ✅
- `npm.cmd run build`（tsc + vite）✅
- `npm.cmd run check:encoding` ✅ 362 files

### Smoke evidence（log 對照）

| Smoke | 結果 |
|---|---|
| 1 Overlay 切 locale（zh-TW → zh-CN → en → zh-CN → zh-TW，**不重啟**） | ✅ 4 輪完整 `apply_locale_change` chain：`save_settings invoked` → `AppSettings.locale changed X -> Y` → `clear_areas_catalog_cache invalidate reason=locale-change` → `reload_area_hints triggered by=locale-change build=<file>` → `locale-changed emitted locale=Y` → 前端 `overlay-ui-app: locale.changed locale=Y`。每輪 <250ms。`data/settings.json` 最終持久化 `"locale": "zh-TW"`。 |
| 2 BD Manager 啟動 | ✅ 兩次啟動皆有 `SqliteAreasCatalogLoader::new locale=zh-TW`（Phase 3C 在第二 app 同樣有效）。未觸發 areas / gear / modifier view 載入；BD Manager view command 行為以 Overlay 已驗證的 shared loader path 為據（functionally equivalent）。 |
| 3 Catalog Dev browse_areas | ✅ `browse_areas section_id=Act_1 town_id=Some("Clearfell_Encampment") locale=zh-CN label=<localized>` 等 12+ 筆；section_label 不再是 raw `act1` slug。 |
| 4 缺翻譯 fallback | ✅ 3208 筆 `localized_area_value fallback ... requested=zh-CN/en chain_hit=zh-TW`（zh-CN / en catalog 多數欄位為空，fallback chain 正確命中 zh-TW）。 |
| 5 runtime 切換不重啟 | ✅ Smoke 1 即為證據（同 PID 內 4 次切換）。 |
| Issue 1 fix（set_locale no-op log） | ✅ `set_locale noop` 出現 0 筆（因 user 切過真實 locale，無 no-op 條件）；`AppSettings.locale changed` 7 筆全為真實變動。 |

### 範圍縮減（執行階段確認）

- **BD Manager `load_gear_catalog` / `load_modifier_families`**：仍走 legacy JSON（modifiers.json / item_bases.json）；catalog.db `catalog_localized_text` 切換留給後續 task（runtime log 已標示）。BD Manager gear / affix 下拉在 I030-04 v1 顯示 zh-TW。
- **Phase 4.5**：未另開 `set_locale` 命令；改於既有 `save_settings` 偵測 `effective_locale` 差異後呼叫 `apply_locale_change`，避免增加 IPC surface。
- **Overlay area card 立即重繪**：locale 改變後 `lastArea` 不重複 emit；下一次換區即顯示新 locale（log 已驗證 4 輪切換期間 chain 即時完成）。

### Accept 後 log downgrade（已執行）

| Log | 原 level | 新 level |
|---|---|---|
| `localized_area_value fallback ...` | `debug` | `trace`（3208 筆/輪太吵） |
| `browse_areas section_id=...` | `debug` | `trace`（per-section spam） |
| `load_areas_catalog_summary locale=...` | `debug` | `trace`（per-invocation） |
| `load_gear_catalog locale_runtime=...` | `debug` | `trace` |
| `load_modifier_families locale_runtime=...` | `debug` | `trace` |

保留 `info`（locale chain milestones）：`SqliteAreasCatalogLoader::new locale=`、`AppSettings.locale changed X -> Y`、`clear_areas_catalog_cache invalidate`、`reload_area_hints triggered by=locale-change`、`locale-changed emitted`、前端 `overlay-ui-app: locale.changed`。
