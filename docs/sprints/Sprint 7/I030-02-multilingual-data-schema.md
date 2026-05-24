# I030-02 Catalog multilingual schema

> **文檔目的**：本文件定義 Sprint 7 中 I030-02 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 build JSON 多語 schema 的完整規格；build JSON 以 I030-07 與 `docs/BUILD_JSON.md` 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-02 Catalog 多語 schema |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I030-01 |

## 需求

為 catalog 資料建立多語 schema，覆蓋 areas / sections / maps / towns / rewards / hints / Client.txt aliases，以及 skills、item bases、modifiers 等 catalog domain 資料的 stable identity、localized fields、source metadata、fallback 與 migration 需要的欄位。

## Scope

- 定義 `areas.json` / catalog DB 的多語資料模型。
- 定義 localized text 結構、source locale、fallback locale 與缺失翻譯表示方式。
- 定義 `areas.json` 中 sections / maps / town special map 的 order 與 identity。
- 定義 `Client.txt` `zh-CN` / `zh-TW` / `en` area aliases 如何對應到 stable area id。
- 定義 rewards label / text / priority / completion identity 在多語資料中的表示方式。
- 定義 skills / item bases / modifiers 的 shared catalog identity、localized names、source metadata 與 fallback 需求。
- 定義 catalog loader 對 Overlay / BD Manager / Catalog Dev 回傳的 typed contract。
- 更新對應 schema SOT 文檔。

Non-goals：

- 不實作 migration；由 I030-04 完成。
- 不實作 app 顯示；由 I030-04 完成。
- 不定 build JSON schema；由 I030-07 完成。
- 不包含 passive schema。

## 驗證方式

- schema 文檔能描述現有 `areas.json` 與 catalog domain data 每類欄位如何映射到多語結構。
- schema 明確保留 Client.txt area aliases，不以 UI 顯示名稱作為唯一 lookup key。
- skills / bases / modifiers 有明確 stable id、localized display、source metadata 與 fallback 語意。
- `npm.cmd run check:encoding`。

## 成功標準

- I030-04 可以按本 schema migration 現有資料並實作讀取與顯示。

## 需要同步哪些文檔

- `docs/AREAS_JSON.md`
- `docs/CATALOG_DB_SCHEMA.md`
- `docs/CATALOG_SQLITE.md`（若 DB import / export 契約受影響）
- `docs/ARCHITECTURE.md`
- 必要時新增或更新 catalog schema SOT 文檔
- `docs/SPRINTS.md`

## Dependencies

- I030-01 全鏈路 locale 架構。

## 決策記錄

### Step 4 execution plan（2026-05-24）

- 新增 `docs/CATALOG_LOCALE_SCHEMA.md` 作為 catalog domain data 多語 schema SOT。
- `docs/AREAS_JSON.md` 保留現行 v1 areas shape 與顯示語意，新增 vNext schema 連結，避免混淆「已實作」與「migration contract」。
- `docs/CATALOG_DB_SCHEMA.md` 保留目前 SQLite v2 DDL，新增 vNext contract 連結；I030-04 才實作具體 DDL / migration。
- `docs/CATALOG_SQLITE.md` 補充目前 runtime 仍是 v2，I030 vNext 會使用 stable id + `Client.txt` aliases。
- `docs/ARCHITECTURE.md` 與 `docs/README.md` 同步新增 schema SOT ownership。
- 不改 runtime code、不 migration data、不修改 `schema.sql`。

### Schema decisions

- Catalog multilingual schema 使用 stable identity + localized display 分層；display name 不作為 lookup identity。
- Areas vNext 引入 `schemaVersion: 2`、section / town / map stable id、`displayName`、optional `clientAliases`、order 欄位與 localized hint / townHint。
- Map / town stable id 優先使用 poe2db locale-independent page slug（例如 `The_Riverbank`）；poe2db 頁內 `Id: G1_1` 保存為 source id，不作主 id。
- poe2db `/tw/Act` 作為 section / act entry discovery 與 ordering seed；`/tw/{slug}`、`/cn/{slug}`、`/us/{slug}` 分別提供繁中、簡中、英文 display name。
- `Client.txt` raw area name 優先透過所有 locale 的 `displayName` values 對應 stable area id；只有顯示名以外的舊名、標點差異或 game-log-specific 名稱才進 `clientAliases`。同一 lookup name 對多 area id 是 validation error。
- Rewards vNext 使用 stable `id` / `completionKey`，`label` 與 `text` 多語；`priority`、tags、completion identity 不多語。
- Skills 以 `resource + slug` 為 stable identity，其中 `slug` 使用 poe2db skill page slug（如 `Boneshatter`）；頁內 `Id` / `BaseType` 保存為 source ids。
- Item bases 以 `item_slug` 為 item id、`category_slug` 為 poe2db source page id（如 `Crude_Claw` under `Claws`）；三語 display name 從 `/tw|cn|us/{category_slug}` 的 item row 對齊。
- Modifiers 以 `mod_families` 的 modifier family id 作 primary id（如 `Dexterity`）；tier rows 只保留 deterministic row key 作明細，不作 build / gear reference id。
- Loader contract 分層：
  - Overlay 回傳 resolved display + stable ids。
  - BD Manager 回傳 resolved labels + stable refs。
  - Catalog Dev 回傳 raw localized values + missing locale / alias collision diagnostics。
- Missing display translation 不是 gameplay runtime error；Overlay silent fallback，Catalog Dev 顯示診斷；alias collision 才 warn/error。
- 本 task 是 docs/schema contract；無 runtime diagnostic log。I030-04 實作 migration / loader / display 時才加入 catalog import、alias lookup、fallback diagnostics log。

## 驗收操作與 log 對照表

| 手動步驟 | 預期文件 / log |
|----------|----------------|
| 閱讀 `CATALOG_LOCALE_SCHEMA.md`，確認 areas / rewards / Client.txt aliases / skills / bases / modifiers 都有 vNext mapping | 無 runtime log；docs-only |
| 對照 `AREAS_JSON.md`、`CATALOG_DB_SCHEMA.md`、`CATALOG_SQLITE.md`，確認現行 v1/v2 與 vNext contract 沒有混寫為已實作 | 無 runtime log；docs-only |
| 執行 `npm.cmd run check:encoding` | 命令通過 |

## 成果

### Step 4 implementation result（2026-05-24）

- 新增 [CATALOG_LOCALE_SCHEMA.md](../../CATALOG_LOCALE_SCHEMA.md) 作為 catalog domain data 多語 schema SOT。
- 定義 shared schema concepts：
  - `LocaleCode`、`LocalizedText`、`LocalizedStringList`、`SourceMetadata`。
  - shared resolver fallback order：display locale → fallback locale → source locale → first non-empty → `""`。
- 定義 areas vNext：
  - `schemaVersion: 2`、section / town / map stable id、`displayName`、optional `clientAliases`、order、localized hint / townHint。
  - area stable id 優先使用 poe2db page slug；如 `The_Riverbank` 可同時 link 到 `/tw/The_Riverbank`、`/cn/The_Riverbank`、`/us/The_Riverbank`。
  - poe2db page `Id`（如 `G1_1`）保存為 `sourceIds.poe2dbGameId`，供診斷與 validation。
  - `Client.txt` raw area name 由 `displayName.values[*]` 加 optional `clientAliases.values[*]` 建 lookup index；`clientAliases` 不重複存與 `displayName` 相同的名字；lookup collision 是 validation error。
- 定義 rewards vNext：
  - stable reward `id` / optional `completionKey`。
  - localized `label` / `text`。
  - non-localized `priority`、tags、completion identity。
- 定義 skills / item bases / modifiers 多語 schema：
  - skills 使用 `resource + slug` identity；`slug` 對應 poe2db page slug，例如 `Boneshatter`。
  - item bases 使用 `item_slug` 作 item id、`category_slug` 作 source page id，例如 `Crude_Claw` / `Claws`。
  - modifiers 使用 modifier family id 作 primary id；source page / category / tier rows 作 family 底下的明細資料，row key 由非 localized 欄位 deterministic 產生。
- 定義 loader contract：
  - Overlay：resolved display + stable ids。
  - BD Manager：resolved labels + stable refs。
  - Catalog Dev：raw localized values + missing locale / alias collision diagnostics。
- 同步文檔索引與摘要：
  - [README.md](../../README.md)
  - [ARCHITECTURE.md](../../ARCHITECTURE.md)
  - [LOCALE_ARCHITECTURE.md](../../LOCALE_ARCHITECTURE.md)
  - [AREAS_JSON.md](../../AREAS_JSON.md)
  - [CATALOG_DB_SCHEMA.md](../../CATALOG_DB_SCHEMA.md)
  - [CATALOG_SQLITE.md](../../CATALOG_SQLITE.md)
- 更新 [SPRINTS.md](../../SPRINTS.md) 與本 task doc 狀態為 `In progress`。
- 未改 runtime code、未 migration data、未修改 `schema.sql`。

### Step 4 verification（2026-05-24）

| 項目 | 結果 |
|------|------|
| `npm.cmd run check:encoding` | Pass |
| Scope check | Pass；本次只新增 / 同步 schema docs，未改 runtime code、DB DDL 或 data migration |
| Diagnostic logging | 不適用；docs-only task，無 runtime 行為改動 |

### Step 5 acceptance（2026-05-24）

- **Accept**：`CATALOG_LOCALE_SCHEMA.md` 已定義 catalog domain data 多語 schema SOT，覆蓋 areas、Client.txt lookup、rewards、skills、item bases、modifiers 與 loader contracts。
- Schema 決策已收斂：
  - areas / maps / towns 優先使用 poe2db locale-independent page slug 作 stable id。
  - `displayName` 是預設 lookup name；`clientAliases` 只保存顯示名以外的舊名、標點差異或 game-log-specific 名稱。
  - skills 使用 poe2db skill page slug；item bases 使用 `item_slug` + `category_slug`；modifiers 使用 `mod_families` family id 作 primary id。
- 文檔同步已完成：`README.md`、`ARCHITECTURE.md`、`LOCALE_ARCHITECTURE.md`、`AREAS_JSON.md`、`CATALOG_DB_SCHEMA.md`、`CATALOG_SQLITE.md`、`SPRINTS.md`。
- 驗收確認：本 task 為 docs-only schema contract，無 runtime diagnostic log 需要 downgrade；`npm.cmd run check:encoding` Pass，`git diff --check` Pass。
