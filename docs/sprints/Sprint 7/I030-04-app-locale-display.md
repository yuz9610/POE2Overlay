# I030-04 App locale display

> **文檔目的**：本文件定義 Sprint 7 中 I030-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責新增翻譯內容；不負責 Catalog Dev pipeline 流程優化，該 scope 見 I027-04。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-04 三 app 多語讀取與顯示 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | In Progress |
| Dependencies | I030-02, I030-07 |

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

依 [PROJECT_WORKFLOW.md § Diagnostic logging](../../PROJECT_WORKFLOW.md#diagnostic-loggingtask-execute--accept)，Step 4 實作時須伴隨對應 log，Step 5 由 agent 自行讀 log 對照。

| 手動步驟 | 預期 log（target / 關鍵字） | 預期 level | 對應檔 |
|----------|--------------------------|----------|--------|
| 啟動三 app | `target=poe2overlay::storage`、`SqliteAreasCatalogLoader::new locale=<zh-TW\|zh-CN\|en>` | `info`（loader 建構 milestone） | `logs/overlay.log` / `logs/bd_manager.log` |
| SettingsPanel 切 locale = `zh-CN` | `target=poe2overlay::settings`、`AppSettings.locale changed zh-TW -> zh-CN`；接著 `target=poe2overlay::storage`、`clear_areas_catalog_cache invalidate`；接著 `reload_area_hints triggered by=locale-change`；emit `locale-changed` | `info`（milestone） | `logs/overlay.log` |
| Overlay 切 locale 後換區 | `target=poe2overlay::storage`、`localized_area_value record=<area_id> locale=zh-CN matched` | `debug` | `logs/overlay.log` |
| 缺翻譯 fallback 觸發 | `target=poe2overlay::storage`、`localized_area_value fallback record=<id> requested=en chain_hit=zh-TW` | `debug` | `logs/overlay.log` |
| BD Manager `load_gear_catalog` 收到非 `zh-TW` locale | `target=poe2bd::bd_catalog`、`load_gear_catalog locale=zh-CN json-path-fallback`（明示 JSON path 暫不支援 non-zh-TW） | `info` | `logs/bd_manager.log` |
| Catalog Dev `browse_areas` | `target=poe2catalogdev::browse`、`browse_areas section_id=act1 town_id=<id> locale=<...> label=<...>` | `debug` | `logs/catalog_dev.log` |
| `locale-changed` 前端接收 | `target=appLog frontend`、`useOverlayData locale-changed received locale=<...>` | `info` | （在 dev console / `logs/overlay.log`） |

`POE2OVERLAY_LOG` 建議（驗收時）：

```
POE2OVERLAY_LOG=info,poe2overlay::storage=debug,poe2bd::bd_catalog=debug,poe2catalogdev::browse=debug
```

Agent Step 5 讀 log 命令參考：

```pwsh
Get-Content logs/overlay.log -Tail 200 | Select-String "locale|localized_area_value|SqliteAreasCatalogLoader|reload_area_hints"
Get-Content logs/bd_manager.log -Tail 100 | Select-String "load_gear_catalog|load_areas_catalog_summary|locale"
Get-Content logs/catalog_dev.log -Tail 100 | Select-String "browse_areas|section_label"
```

Accept 後 downgrade 計畫：

- 保留 `info` milestones：`SqliteAreasCatalogLoader::new locale=...`、`AppSettings.locale changed`、`reload_area_hints triggered by=locale-change`、`load_gear_catalog locale=... json-path-fallback`。
- Downgrade 到 `trace`（或移除）：`localized_area_value record=... matched`、`browse_areas section_id=...`、`useOverlayData locale-changed received`。

## 成果

待 Step 5 回填。
