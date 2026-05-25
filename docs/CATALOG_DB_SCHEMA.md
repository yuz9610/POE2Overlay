# `catalog.db` Schema

> **文檔目的**：本文件記錄 `catalog.db` 的表結構、欄位語意、程式入口與手動檢查方式。  
> **不負責**：啟用、匯入與驗證流程請看 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)；DDL 仍以程式碼中的 `schema.sql` 為最終來源。

**DDL 單一真相來源**：[`src-tauri/src/storage/catalog/sqlite/schema.sql`](../src-tauri/src/storage/catalog/sqlite/schema.sql)  
**目前 schema**：**catalog schema 1.0**（正規化 gems / item bases / modifiers；多語 `catalog_localized_text`；stable-id areas；reward order key）  
**SQLite migration version**：`schema_version.version = 5`。這是內部 migration 版本，不是對外資料 schema 版本。

多語 schema contract 見 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)。本文件描述 catalog schema 1.0 的目前 SQLite DDL；更早的 SQLite / JSON shape 一律視為 legacy。DDL 最終來源仍是 `schema.sql`。

Catalog 由 SQLite（`data/catalog.db`）提供；匯入與驗證見 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)。

| 項目 | 說明 |
|------|------|
| 路徑 | `data/catalog.db` |
| Git | `data/catalog.db` 是 runtime DB；候選與中間產物在 ignored `data/stage/` |
| 外鍵 | `PRAGMA foreign_keys = ON` |
| 日誌 | `PRAGMA journal_mode = WAL`（連線時設定） |

---

## 總覽

```mermaid
erDiagram
    schema_version {
        int id PK "always 1"
        int version "currently 5"
    }
    catalog_imports {
        text resource PK
        int source_mtime
        int row_count
    }
    catalog_area_sections ||--o{ catalog_area_entries : section_id
    catalog_area_entries ||--o{ catalog_area_rewards : area_id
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
| Localized | `catalog_localized_text` | catalog schema 1.0 localized rows |
| Areas legacy | `area_sections` … `area_map_rewards` | legacy only；schema 1.0 runtime 不讀 |
| Areas 1.0 | `catalog_area_sections`, `catalog_area_entries`, `catalog_area_rewards` + `catalog_localized_text.resource = areas` | `areasInfo_{locale}.json` + Catalog Dev candidate DB |
| Gems | `gems` | Catalog Dev pipeline |
| Item bases | `item_bases` | Catalog Dev pipeline |
| Modifiers | `modifiers`, `modifier_families` | Catalog Dev pipeline |
| Reminders | `flask_reminders`, `gem_reminders`, `reminder_sources` | `flask_reminders.json`, `gem_reminders.json` |

**不在 DB**：使用者 `settings` / `profile` / `build`（仍直接讀 JSON）。

---

## Meta

### `schema_version`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | `INTEGER PK CHECK (id = 1)` | 固定單列 |
| `version` | `INTEGER NOT NULL` | 目前 **`5`**；內部 migration 版本，對外 schema 名稱為 **catalog schema 1.0** |

Legacy migration notes:

- migration 1 → 2：Rust [`migrate.rs`](../src-tauri/src/storage/catalog/sqlite/migrate.rs) 刪除舊表 `catalog_documents`、更新版本列。
- migration 2 → 3：新增 `catalog_localized_text`。
- migration 3 → 4：新增 `catalog_area_sections` / `catalog_area_entries` / `catalog_area_rewards`，供 Catalog Dev candidate DB 使用 stable area id。
- migration 4 → 5：重建 `catalog_area_rewards`，主鍵由 `(area_id, reward_id)` 改為 `(area_id, sort_order)`，避免同一 area 內重複 reward id 失敗。

### `catalog_imports`

取代 v1 的 `catalog_documents`；記錄各 catalog 資源最後匯入時間。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT PK` | 同 `CatalogResource::label()` |
| `source_mtime` | `INTEGER NOT NULL` | 來源 JSON 的 Unix **毫秒** |
| `row_count` | `INTEGER NOT NULL` | 匯入列數 |

---

## Areas Legacy（schema 1.0 之前）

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

## Areas 1.0

Catalog Dev 生成候選 DB 時不再寫入 legacy `area_*` tables；區域結構使用 stable ids，玩家可見文字寫入 `catalog_localized_text`。Overlay、BD Manager 與 Catalog Dev 都以本節新格式為 schema 1.0 areas 來源。

生成規則：

- `areasInfo_zh-TW.json` 是結構基準；sections、town、maps、reward order 由此檔決定。
- `areasInfo_zh-CN.json` / `areasInfo_en.json` 若存在，會讀取同 id 的 `defaultHint` / `hint` / `townHint` / `rewards[].label` / `rewards[].text`。
- 其他語系檔案缺失、或缺少對應 area / reward id 時，仍寫入該 locale row，`catalog_localized_text.value = ""`。
- Candidate DB 的 areas 不支援 legacy `area_sections` / `area_maps` fallback；缺資料應在新 tables 或 localized rows 補齊。

### `catalog_area_sections`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `section_id` | `TEXT PK` | stable section id（如 `Act_1`） |
| `sort_order` | `INTEGER NOT NULL` | 顯示順序 |

### `catalog_area_entries`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `area_id` | `TEXT PK` | stable town / map id（poe2db slug 或 `_dev_pending:*`） |
| `section_id` | `TEXT NOT NULL` → `catalog_area_sections` | 所屬 section |
| `kind` | `TEXT NOT NULL` | `town` / `map` |
| `sort_order` | `INTEGER NOT NULL` | section 內順序；town 為 0 |
| `town_id` | `TEXT NOT NULL` | map 所屬 town id；town entry 為空 |
| `pending` | `INTEGER NOT NULL` | `_dev_pending:*` marker |

### `catalog_area_rewards`

| 欄位 | 型別 | 說明 |
|------|------|------|
| `area_id` | `TEXT NOT NULL` → `catalog_area_entries` | map id |
| `reward_id` | `TEXT NOT NULL` | stable reward id |
| `sort_order` | `INTEGER NOT NULL` | map 內 reward 順序 |
| `priority` | `TEXT NOT NULL` | `""` / `Q` / `M` / `H` / `O` |
| `tags_json` | `TEXT NOT NULL` | reward tags JSON array |

PK：`(area_id, sort_order)`。`reward_id` 不是唯一鍵，因為同一 area 內可能有多筆相同 reward id 但不同 order 的資料。索引：`idx_catalog_area_entries_section`、`idx_catalog_area_entries_kind`、`idx_catalog_area_rewards_area`。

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

### `catalog_localized_text`（schema 1.0）

Catalog schema 1.0 的多語文字表。Catalog Dev browse 已讀取此表；Overlay runtime loader 目前仍讀 legacy areas 表，後續 I030 runtime migration 會逐步消費此表。

| 欄位 | 型別 | 說明 |
|------|------|------|
| `resource` | `TEXT NOT NULL` | 如 `skill_gems`、`item_bases`、`modifiers` |
| `record_key` | `TEXT NOT NULL` | slug / `item_slug` / modifier row key |
| `field` | `TEXT NOT NULL` | 邏輯欄位名（`name`、`mod_text`、`group`…） |
| `locale` | `TEXT NOT NULL` | `zh-TW` / `zh-CN` / `en` |
| `value` | `TEXT NOT NULL` | 該語系顯示字串 |

PK：`(resource, record_key, field, locale)`。

Candidate DB 生成時，`areasInfo_{locale}.json` 也會寫入本表：

| resource | record_key | field |
|----------|------------|-------|
| `areas` | area id（如 `The_Riverbank`） | `name` / `hint` / `town_hint` / `default_hint` |
| `areas` | `{areaId}|{sortOrder}|{rewardId}` | `reward_label` / `reward_text` |

`zh-TW` 是必備基準；`zh-CN` / `en` 檔案不存在或缺少對應 id 時，candidate DB 仍寫入該 locale row，`value` 為空字串。Reward localized row 的 `record_key` 使用 `{areaId}|{sortOrder}|{rewardId}`，與 `catalog_area_rewards` 的 `(area_id, sort_order)` 主鍵一致。

---

## 程式入口

| 資料 | API | SQLite 模組 |
|------|-----|----------------|
| Areas | `read_areas_catalog()` | `SqliteAreasCatalogLoader` |
| Catalog Dev areas browse | `load_catalog_dev_browse_summary` / `load_catalog_dev_browse_detail` | `catalog_area_*` + `catalog_localized_text` |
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

Legacy DB：刪除 `data/catalog.db` 後重啟 app，或依賴自動 migration + JSON re-import。

---

## 變更 schema 時

1. 改 `schema.sql` + `migrate.rs`
2. **更新本文件**
3. 若涉及 catalog 多語 identity / localized fields / aliases，同步 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)
4. 更新 migration 指南
5. `npm.cmd run check:encoding`，並啟動 app 驗證
