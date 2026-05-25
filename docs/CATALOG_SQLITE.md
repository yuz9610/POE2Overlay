# Catalog SQLite

> **文檔目的**：本文件說明 `data/catalog.db` 的啟用範圍、匯入規則、程式入口與驗證方式。  
> **不負責**：完整資料表 schema 在 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；整體 storage ownership 在 [ARCHITECTURE.md](./ARCHITECTURE.md)。

遊戲靜態 catalog（areas、skills、item bases、modifiers、reminders）執行期由 **`data/catalog.db`** 提供。來源仍是 repo 內 JSON；首次讀取或 JSON 比 DB 新時自動匯入。

完整表結構見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)。Catalog domain 多語 vNext contract 見 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)；I030-04 migration 前，SQLite runtime 仍是 v2。

## 範圍

| 資料 | 來源 JSON | SQLite 行為 |
|------|-----------|-------------|
| Areas | `data/areas.json` | 寫入 `AreasCatalog`，匯入 areas 正規化表 |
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

Areas 目前僅讀 `areas.json` v1；區域名仍必須與 `Client.txt` 的 `[SCENE] Set Source [...]` UTF-8 字串一致。I030 vNext 會改為 stable area id + multi-locale `clientNames` aliases；schema contract 見 [CATALOG_LOCALE_SCHEMA.md § Areas JSON vNext](./CATALOG_LOCALE_SCHEMA.md#areas-json-vnext)。

## 程式入口

| API | 用途 |
|-----|------|
| `read_areas_catalog()` | `area_hints` 讀取 areas catalog（JSON 較新時先 re-import） |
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

### poe2db stage pipeline

Catalog Dev pipeline 的新命名是 **抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布**。所有步驟產物統一放在 `data/stage/`：

| Step | 產物 | Gate |
|------|------|------|
| 抓取 | `data/stage/fetch/` raw artifacts、manifest、events | 抓取失敗只影響後續可生成範圍 |
| 清理 | `data/stage/clean/` cleaned records、validation summary | **不作 gate**；只作診斷與人工修正參考 |
| 生成 | `data/stage/catalog-dev/catalog.db` 候選 DB | 不 replace runtime DB |
| 對比 | `data/stage/diff/diff-report.json` | 只比較候選 DB 與 `data/catalog.db` |
| 編輯 | Catalog Dev 直接編輯候選 DB | 編輯後可重新對比 |
| 發布 | `data/stage/publish/` report；`data/stage/backup/` backup | 發布前自動備份，再 replace `data/catalog.db` |

對比範圍只看 DB：baseline 是目前 runtime **`data/catalog.db`**，candidate 是 **`data/stage/catalog-dev/catalog.db`**（smoke 可使用獨立 stage DB）。raw / cleaned JSON 不直接參與 diff gate。

舊 I029 命令仍可作 transitional helper：

```pwsh
npm.cmd run export:catalog-baseline
npm.cmd run diff:poe2db
npm.cmd run diff:poe2db:smoke
```

發布僅透過 Catalog Dev **資料管理 → 發布**（或 transitional 導入 tab）觸發；不得由清理步直接更新 runtime DB。

Contract 見 [CATALOG_LOCALE_SCHEMA.md § Diff contract](./CATALOG_LOCALE_SCHEMA.md#poe2db-diff-contract-i029-03) 與 [Publish contract](./CATALOG_LOCALE_SCHEMA.md#poe2db-publish-contract-i029-04-successor)。

- 區域提示、赛季奖励（`areas.json`）、提醒、BD Skills 卡片、Equipment 推薦與 JSON 來源一致。
- 修改 `areas.json` 後，overlay 日誌監聽迴圈會偵測 **areas.json mtime** 變更 → re-import `catalog.db` → 若已在某區域會重發 `area-changed`（無須重啟）。若未自動更新，可刪除 `data/catalog.db` 後重啟。

## 變更 schema

1. 修改 `src-tauri/src/storage/catalog/sqlite/schema.sql` 與 `migrate.rs`
2. 更新 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)
3. 若變更多語 identity、localized text、Client.txt aliases 或 fallback contract，更新 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)
4. 視需要更新本文件
5. 執行 `npm.cmd run check:encoding` 並手動驗證上述項目
