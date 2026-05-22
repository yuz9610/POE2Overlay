# Catalog SQLite

> **文檔目的**：本文件說明 `data/catalog.db` 的啟用範圍、匯入規則、程式入口與驗證方式。  
> **不負責**：完整資料表 schema 在 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；整體 storage ownership 在 [ARCHITECTURE.md](./ARCHITECTURE.md)。

遊戲靜態 catalog（areas、skills、item bases、modifiers、reminders）執行期由 **`data/catalog.db`** 提供。來源仍是 repo 內 JSON；首次讀取或 JSON 比 DB 新時自動匯入。

完整表結構見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)。

## 範圍

| 資料 | 來源 JSON | SQLite 行為 |
|------|-----------|-------------|
| Areas | `data/areas.json` + `data/season_rewards.json` | 合併為 `AreasCatalog`，寫入 areas 正規化表 |
| Gems | `data/skills/poe2_*_gems_tw.json` | 寫入 `gems` |
| Item bases | `data/poe2_item_bases_tw.json` | 寫入 `item_bases` |
| Modifiers | `data/poe2_modifiers_tw.json` | 寫入 `modifiers` / `modifier_families` |
| Reminders | `data/flask_reminders.json`、`data/gem_reminders.json` | 寫入 reminder 表 |

不在 DB：`data/settings.json`、`data/profile/*.json`、`data/build/*.json`（仍由各模組直接讀寫 JSON）。

## 雙 binary

Overlay 與 BD Manager 共用同一 `data/catalog.db`（與 `paths.rs` 解析的 `data/` 同目錄）。Cargo **無** catalog feature flag；兩個 exe 皆連結 SQLite backend。

## 匯入規則

第一次讀取某資源時，若 `data/catalog.db` 不存在、DB 無該資源匯入紀錄，或來源 JSON 比 DB 中的 `source_mtime` 新，程式會重新匯入。

改 JSON 後若要強制重建，可刪除 `data/catalog.db` 再啟動 app。`catalog.db` 是執行期產物，不提交到 Git（便攜包腳本亦會略過複製）。

Areas 會同時讀 `areas.json` 與 `season_rewards.json`，以區域名合併；區域名仍必須與 `Client.txt` 的 `[SCENE] Set Source [...]` UTF-8 字串一致。

## 程式入口

| API | 用途 |
|-----|------|
| `read_areas_catalog()` | `area_hints` 讀取合併後的 areas + season rewards |
| `read_catalog_json(CatalogResource::...)` | `gem_data`、reminders 等讀取 catalog 資料（經 SQLite store） |
| `get_equipment_recommendation` | 直接查 SQL 裝備底材與詞綴 tier |

## 驗證

```pwsh
npm.cmd run check:encoding
npm.cmd run build
cd src-tauri
cargo clippy -- -D warnings
npm.cmd run tauri -- dev
```

- 區域提示、Season 獎勵、提醒、BD Skills 卡片、Equipment 推薦與 JSON 來源一致。
- 修改 `areas.json` 等來源後，刪除 `catalog.db` 或等 mtime 觸發 re-import，重啟後應反映新資料。

## 變更 schema

1. 修改 `src-tauri/src/storage/catalog/sqlite/schema.sql` 與 `migrate.rs`
2. 更新 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)
3. 視需要更新本文件
4. 執行 `npm.cmd run check:encoding` 並手動驗證上述項目
