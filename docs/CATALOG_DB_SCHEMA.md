# `catalog.db` Schema

> **文檔目的**：本文件記錄 `catalog.db` 的表結構、欄位語意、程式入口與手動檢查方式。  
> **不負責**：啟用、匯入與驗證流程請看 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)；DDL 仍以程式碼中的 `schema.sql` 為最終來源。

**DDL 單一真相來源**：[`src-tauri/src/storage/catalog/sqlite/schema.sql`](../src-tauri/src/storage/catalog/sqlite/schema.sql)  
**目前版本**：**v2**（正規化 gems / item bases / modifiers；v1 的 `catalog_documents` JSON blob 已移除）

多語 vNext schema contract 見 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)。本文件仍描述目前實作中的 SQLite v2 DDL；I030-04 實作 migration 前，不把 vNext 表視為已存在。

Catalog 由 SQLite（`data/catalog.db`）提供；匯入與驗證見 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)。

| 項目 | 說明 |
|------|------|
| 路徑 | `data/catalog.db` |
| Git | 不提交；來源仍為 `data/*.json` |
| 外鍵 | `PRAGMA foreign_keys = ON` |
| 日誌 | `PRAGMA journal_mode = WAL`（連線時設定） |

---

## 總覽

```mermaid
erDiagram
    schema_version {
        int id PK "always 1"
        int version "currently 2"
    }
    catalog_imports {
        text resource PK
        int source_mtime
        int row_count
    }
    area_sections ||--o| area_towns : "1 town / section"
    area_sections ||--o{ area_maps : section_id
    area_towns ||--o{ area_maps : town_name
    area_maps ||--o{ area_map_rewards : map_name
    modifiers ||--o{ modifier_families : modifier_id
    gems {
        text resource PK2
        text slug PK2
    }
    item_bases {
        int id PK
        text name
        text group_name
    }
```

| 區塊 | 表 | 來源 JSON |
|------|-----|-----------|
| Meta | `schema_version`, `catalog_imports` | — |
| Localized (schema v3) | `catalog_localized_text` | poe2db generated staging schemaVersion 3 |
| Areas | `area_sections` … `area_map_rewards` | `areas.json` |
| Gems | `gems` | `data/skills/poe2_*_gems_tw.json`（4 檔） |
| Item bases | `item_bases` | `poe2_item_bases_tw.json` |
| Modifiers | `modifiers`, `modifier_families` | `poe2_modifiers_tw.json` |
| Reminders | `flask_reminders`, `gem_reminders`, `reminder_sources` | `flask_reminders.json`, `gem_reminders.json` |

**不在 DB**：使用者 `settings` / `profile` / `build`（仍直接讀 JSON）。

---

## Meta

### `schema_version`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK CHECK (id = 1)` | 固定單列 |
| `version` | `INTEGER NOT NULL` | 目前 **`3`**（v3 新增 `catalog_localized_text`） |

v1 → v2：Rust [`migrate.rs`](../src-tauri/src/storage/catalog/sqlite/migrate.rs) 刪除舊表 `catalog_documents`、更新版本列。  
v2 → v3：新增 `catalog_localized_text`（poe2db generated **schemaVersion 3** staging 全語系）。

### `catalog_imports`

取代 v1 的 `catalog_documents`；記錄各 catalog 資源最後匯入時間。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT PK` | 同 `CatalogResource::label()` |
| `source_mtime` | `INTEGER NOT NULL` | 來源 JSON 的 Unix **毫秒** |
| `row_count` | `INTEGER NOT NULL` | 匯入列數 |

---

## Areas（正規化）

區域名必須與 `Client.txt` `[SCENE] Set Source […]` **UTF-8 位元組一致**（[ENCODING.md](./ENCODING.md)）。

### `area_sections`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK AUTOINCREMENT` | |
| `name` | `TEXT NOT NULL UNIQUE` | 章節名 |
| `sort_order` | `INTEGER NOT NULL` | 匯入順序 |

### `area_towns`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `name` | `TEXT PK` | 城鎮區域名 |
| `section_id` | `INTEGER NOT NULL UNIQUE` → `area_sections` | 每章節恰好一個 town |
| `default_hint` | `TEXT` | |
| `season_reward` | `TEXT` | **已廢止**（保留欄位相容舊 DB；新匯入恒為空；赛季奖励在 `area_map_rewards`） |

### `area_maps`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `name` | `TEXT PK` | 地圖區域名 |
| `section_id` | `INTEGER NOT NULL` → `area_sections` | |
| `town_name` | `TEXT NOT NULL` → `area_towns` | |
| `hint` / `town_hint` | `TEXT` | |
| `season_reward` | `TEXT` | **已廢止**（新匯入恒為空） |

### `area_map_rewards`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK AUTOINCREMENT` | |
| `map_name` | `TEXT NOT NULL` → `area_maps` | |
| `sort_order` | `INTEGER NOT NULL` | `UNIQUE(map_name, sort_order)` |
| `label` / `text` / `priority` | `TEXT` | 收集任務等 |

索引：`idx_area_maps_section`、`idx_area_maps_town`、`idx_area_map_rewards_map`。

---

## `gems`

四種 gem JSON 合併一表，以 `resource` 區分。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT NOT NULL` | `skill_gems` / `support_gems` / `lineage_support_gems` / `spirit_gems` |
| `slug` | `TEXT NOT NULL` | 英文 slug |
| `gem_class` | `TEXT` | |
| `source_page` | `TEXT` | |
| `name` | `TEXT` | 繁中名 |
| `cut_level` | `INTEGER` | 可 NULL |
| `raw_tags` | `TEXT` | |
| `source_url` | `TEXT` | |
| `support_requirement_text` | `TEXT` | |
| `support_required_strength` | `INTEGER` | |
| `support_required_dexterity` | `INTEGER` | |
| `support_required_intelligence` | `INTEGER` | |
| `reservation_text` | `TEXT` | |
| `reservation_spirit` | `INTEGER` | |
| `extra_reservation_text` | `TEXT` | |
| `extra_reservation_spirit` | `INTEGER` | |

**PK**：`(resource, slug)` · 索引：`idx_gems_resource`

`read_catalog_json(SkillGems)` 等：自表重建 JSON 陣列（與原檔等價）。

---

## `item_bases`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK AUTOINCREMENT` |  surrogate key（JSON 中 `name` 可能重複） |
| `name` | `TEXT NOT NULL` | 繁中底材名 |
| `group_name` | `TEXT NOT NULL` | JSON 的 `group` |
| `category` | `TEXT NOT NULL` | |
| `category_norm` | `TEXT NOT NULL` | 匯入時正規化（去空白、全形括號） |
| `category_root` | `TEXT NOT NULL` | `category_norm` 在 `(` 前的根類別 |
| `category_slug` | `TEXT` | |
| `attribute_category` | `TEXT` | |
| `attribute_category_norm` | `TEXT` | |
| `attribute_category_root` | `TEXT` | |
| `attribute_code` | `TEXT` | |
| `requirement_level` | `INTEGER` | |
| `requirement_strength` | `INTEGER` | |
| `requirement_dexterity` | `INTEGER` | |
| `requirement_intelligence` | `INTEGER` | |
| `item_slug` | `TEXT` | |
| `source` | `TEXT` | |

索引：

- `idx_item_bases_name_group` — `(name, group_name, category)`
- `idx_item_bases_group_root` — `(group_name, category_root)`
- `idx_item_bases_group_norm` — `(group_name, category_norm)`
- `idx_item_bases_group_level` — `(group_name, requirement_level)`

裝備推薦：[`equipment_query.rs`](../src-tauri/src/storage/catalog/sqlite/equipment_query.rs) 依 `group` + `name IN (basePool)` 查詢，category 比對在 Rust（[`category_norm.rs`](../src-tauri/src/storage/catalog/category_norm.rs)）。

---

## `modifiers` + `modifier_families`

### `modifiers`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK AUTOINCREMENT` | |
| `group_name` | `TEXT NOT NULL` | JSON `group` |
| `category` / `category_norm` / `category_root` | `TEXT` | 同 item_bases |
| `category_slug` | `TEXT` | |
| `source_type` | `TEXT NOT NULL` | 如 `normal` |
| `source_title` | `TEXT` | |
| `generation_type` | `TEXT NOT NULL` | `前綴` / `後綴` |
| `generation_type_id` | `TEXT` | |
| `tier` | `TEXT` | 如 `T8` |
| `tier_number` | `INTEGER NOT NULL` | |
| `requirement_level` | `INTEGER` | |
| `name` | `TEXT` | |
| `mod_text` | `TEXT` | |
| `tags` | `TEXT` | |
| `mod_families` | `TEXT` | 原始逗號分隔字串（保留供重建 JSON） |
| `spawn_no` | `TEXT` | |
| `source` | `TEXT` | |

### `modifier_families`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `modifier_id` | `INTEGER` → `modifiers` | |
| `family` | `TEXT NOT NULL` | 自 `mod_families` 拆出 |

**PK**：`(modifier_id, family)`

索引：

- `idx_modifiers_lookup` — `(group_name, source_type, generation_type, requirement_level)`
- `idx_modifiers_group_root` — `(group_name, category_root, generation_type, tier_number)`
- `idx_modifier_families_family` — `(family)`

詞綴 tier 查詢：JOIN `modifier_families`，**不再**載入整份 ~15MB JSON 到記憶體。

---

## Reminders

### `reminder_sources`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT PK` | `flask_reminders` / `gem_reminders` |
| `source_json` | `TEXT NOT NULL` | JSON 的 `source` 物件（poe2db 連結等） |

### `flask_reminders`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `level` | `INTEGER PK` | 角色等級門檻 |
| `life_flask` | `TEXT NOT NULL` | 生命藥劑名 |
| `mana_flask` | `TEXT NOT NULL` | 魔力藥劑名 |

### `gem_reminders`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `req_level` | `INTEGER PK` | 角色等級門檻 |
| `skill_level` | `INTEGER NOT NULL` | 可裝技能 gem 等級 |
| `message` | `TEXT NOT NULL` | 橫幅提示文字 |

讀取：`load_flask_reminders` / `load_gem_reminders` → `read_catalog_json` → 自表重建 `{ source, reminders }` 再反序列化。

### `catalog_localized_text`（schema v3）

poe2db generated **schemaVersion 3** staging 寫入；runtime loader 仍讀 v2 繁中欄位，I030-04 將消費此表。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT NOT NULL` | 如 `skill_gems`、`item_bases`、`modifiers` |
| `record_key` | `TEXT NOT NULL` | slug / `item_slug` / modifier row key |
| `field` | `TEXT NOT NULL` | 邏輯欄位名（`name`、`mod_text`、`group`…） |
| `locale` | `TEXT NOT NULL` | `zh-TW` / `zh-CN` / `en` |
| `value` | `TEXT NOT NULL` | 該語系顯示字串 |

PK：`(resource, record_key, field, locale)`。

---

## 程式入口

| 資料 | API | SQLite 模組 |
|------|-----|----------------|
| Areas | `read_areas_catalog()` | `SqliteAreasCatalogLoader` |
| Gems | `read_catalog_json(SkillGems…)` | `import_catalog` + `catalog_store` |
| Item bases / modifiers（裝備推薦） | `get_equipment_recommendation` | `equipment_query` |
| Item bases / modifiers（JSON 相容讀取） | `read_catalog_json` | 自表重建陣列 |
| Flask / gem reminders | `load_flask_reminders` / `load_gem_reminders` | `import_catalog` + `catalog_store` |

---

## 手動檢查

```pwsh
sqlite3 .\data\catalog.db "SELECT id, version FROM schema_version;"
sqlite3 .\data\catalog.db "SELECT resource, row_count FROM catalog_imports;"
sqlite3 .\data\catalog.db "SELECT COUNT(*) FROM modifiers;"
sqlite3 .\data\catalog.db "SELECT level, life_flask FROM flask_reminders LIMIT 5;"
sqlite3 .\data\catalog.db "SELECT req_level, skill_level, message FROM gem_reminders LIMIT 5;"
```

舊 v1 DB：刪除 `data/catalog.db` 後重啟 app，或依賴自動 migration + JSON re-import。

---

## 變更 schema 時

1. 改 `schema.sql` + `migrate.rs`
2. **更新本文件**
3. 若涉及 catalog 多語 identity / localized fields / aliases，同步 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)
4. 更新 migration 指南
5. `npm.cmd run check:encoding`，並啟動 app 驗證
