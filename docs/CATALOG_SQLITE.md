# Catalog SQLite

`catalog-sqlite` 是可選的 catalog 後端。預設執行仍讀 JSON；啟用 feature 後，遊戲靜態資料會從 JSON 匯入 `data/catalog.db`，再由 SQLite 讀取。

完整表結構見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)。本文件只保留啟用、資料對應與驗證流程，避免 migration 細節散在多份文件。

## 範圍

| 資料 | 來源 JSON | SQLite 行為 |
|------|-----------|-------------|
| Areas | `data/areas.json` + `data/season_rewards.json` | 合併為 `AreasCatalog`，寫入 areas 正規化表 |
| Gems | `data/skills/poe2_*_gems_tw.json` | 寫入 `gems` |
| Item bases | `data/poe2_item_bases_tw.json` | 寫入 `item_bases` |
| Modifiers | `data/poe2_modifiers_tw.json` | 寫入 `modifiers` / `modifier_families` |
| Reminders | `data/flask_reminders.json`、`data/gem_reminders.json` | 寫入 reminder 表 |

不在 DB：`data/settings.json`、`data/profile/*.json`、`data/build/*.json`。這些仍由各模組直接讀寫 JSON。

## 啟用

```pwsh
cd D:\Project\POE2Overlay
$env:POE2OVERLAY_LOG = "debug"
npm.cmd run tauri -- dev -- --features catalog-sqlite
```

僅驗證 Rust（catalog-sqlite）：

```pwsh
cd src-tauri
cargo clippy --features catalog-sqlite -- -D warnings
```

## 匯入規則

第一次讀取某資源時，若 `data/catalog.db` 不存在、DB 無該資源匯入紀錄，或來源 JSON 比 DB 中的 `source_mtime` 新，程式會重新匯入。

改 JSON 後若要強制重建，可刪除 `data/catalog.db` 再以 `--features catalog-sqlite` 啟動。`catalog.db` 是執行期產物，不提交到 Git。

Areas 會同時讀 `areas.json` 與 `season_rewards.json`，以區域名合併；區域名仍必須與 `Client.txt` 的 `[SCENE] Set Source [...]` UTF-8 字串一致。

## 程式入口

| API | 用途 |
|-----|------|
| `read_areas_catalog()` | `area_hints` 讀取合併後的 areas + season rewards |
| `read_catalog_json(CatalogResource::...)` | `gem_data`、reminders 等讀取 catalog JSON 相容資料 |
| `get_equipment_recommendation` | `catalog-sqlite` 下直接查 SQL 裝備底材與詞綴 tier |

## 驗證清單

- `npm.cmd run tauri -- dev` 與 `npm.cmd run tauri -- dev -- --features catalog-sqlite` 顯示的區域提示、Season 獎勵、提醒一致。
- BD Skills 卡片繁中名、輔助屬性與精魂數字一致。
- Equipment 卡片底材推薦與詞綴 tier 一致。
- 修改 `areas.json`、`season_rewards.json` 或 modifiers JSON 後，重啟 SQLite 模式會反映新資料。

## 變更 schema

1. 修改 `src-tauri/src/storage/catalog/sqlite/schema.sql` 與 `migrate.rs`
2. 更新 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)
3. 視需要更新本文件
4. 執行 `npm.cmd run check:encoding`，並以 `--features catalog-sqlite` 啟動驗證
