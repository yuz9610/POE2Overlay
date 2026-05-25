# Catalog Locale Schema

> **文檔目的**：本文件是 catalog domain data 多語 schema 的單一真相來源，定義 areas、Client.txt aliases、rewards、skills、item bases、modifiers 的 stable identity、localized fields、fallback 與 loader contract。
> **不負責**：全鏈路 locale ownership 與 shared resolver 規則見 [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)；實際 SQLite DDL 見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；Build JSON catalog references 見 [BUILD_JSON.md](./BUILD_JSON.md) 與 I030-07。

本文件描述 **catalog schema 1.0** 的 multilingual contract。Catalog Dev candidate DB 與 runtime `data/catalog.db` 都使用 stable-id areas tables 與 `catalog_localized_text`；此文件中早期 v1/v2/v3/v4/v5 字樣若指 SQLite migration 或舊 JSON shape，皆視為 legacy implementation detail；新文檔請以 **schema 1.0** 命名目前格式。

## Schema Goals

Catalog 多語 schema 要同時滿足四件事：

| 目標 | 規則 |
|------|------|
| Stable identity | 優先使用 poe2db locale-independent page slug 作為 id；所有 record 都有不隨顯示語言改變的 id / slug / key。 |
| Client.txt lookup | `displayName` 是預設 lookup name；只有與顯示名不一致的 `Client.txt` 原文才進 optional aliases。 |
| Localized display | 玩家可見 domain text 使用 shared locale resolver。 |
| Migration safety | 現有繁中資料可無損升級為 `sourceLocale: "zh-TW"`。 |

Supported locale set follows [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)：`zh-TW`、`zh-CN`、`en`。

## Poe2DB Stage Pipeline

新版本資料構造流程為 **抓取 → 清理 → 生成候選 catalog.db → DB 對比 → 編輯 → 發布**。所有中間結果統一放在 **`data/stage/`**（gitignore；**不是** runtime SOT）。

| Step | 目錄 | Contract |
|------|------|----------|
| 抓取 | `data/stage/fetch/` | poe2db raw artifact envelope、manifest、run/events |
| 清理 | `data/stage/clean/` | cleaned records、clean manifest、validation summary；**不作 gate** |
| 生成 | `data/stage/catalog.db` | 由 cleaned records 生成新的候選 DB；**不 replace** `data/catalog.db` |
| 對比 | `data/stage/diff/` | 只對比候選 DB 與既有 runtime DB，不對比 raw / cleaned JSON |
| 編輯 | `data/stage/catalog.db` | Catalog Dev 可直接瀏覽 / 編輯候選 DB；編輯後可重新對比 |
| 發布 | `data/stage/publish/` + `data/stage/catalog.db.backup` | 發布 report；replace `data/catalog.db` 前自動備份舊 DB |

Runtime SOT 仍是 **`data/catalog.db`**。候選 DB 只有發布後才成為 runtime catalog。

## Poe2DB Fetch Contract (I029-01)

poe2db 抓取 orchestration 產物寫入 **`data/stage/fetch/`**。Smoke CLI 可使用 `data/stage/fetch-smoke/`；Catalog Dev UI 使用目前 full stage 目錄。清理步從此目錄讀取，不再重新決定 URL 或 locale mapping。

| 項目 | 規則 |
|------|------|
| Locale path | `zh-TW → tw`、`zh-CN → cn`、`en → us`（與上文 poe2db links 一致） |
| Orchestrator | `scripts/poe2db/fetch_poe2db_catalog.ps1`（預設 `-SmokeTest`；`-Full` 全量；`-Domains areas,skills,...` 選域；`-Locales zh-TW,zh-CN,en` 選語系；`-Resume` 略過已完整 artifact） |
| Status / manifest | `fetch-status.json`、`fetch-manifest.json` 含 `selectedDomains`、`resume`、`skippedCount`、`discoveredTotal`、`completedCount`、`fetchFailureCount`、`parseFailureCount`；manifest 含 `locales` |
| Artifact envelope | 每檔 `{ meta, rows }`；areas 另含 `section-index.{locale}.json`、`sections/{SectionSlug}.{locale}.json`（Area 表）、`pages/{mapSlug}.{locale}.json` |
| Domains | `areas/`、`skills/`、`item-bases/`、`modifiers/`（見 task doc smoke 代表頁） |

Smoke 代表 slug：`The_Riverbank`、`Boneshatter`、`Claws`、`Modifiers` / `Claws#ModifiersCalc`。

## Poe2DB Clean Output Contract (I029-02)

清理 orchestration 讀取 **`data/stage/fetch/`**，寫入 **`data/stage/clean/`**（gitignore；**不是** runtime SOT）。清理步只負責標準化資料與輸出 diagnostics；validation summary **不作 gate**，後續生成可用 warnings / errors 輔助人工修正，但 gate 由 DB 對比與發布前檢查承擔。

| 項目 | 規則 |
|------|------|
| Orchestrator | `scripts/poe2db/process_poe2db_catalog.mjs`（`npm.cmd run process:poe2db:smoke` 或 `process:poe2db`；`--domains` / `--locales` 局部清理；Catalog Dev Pipeline **清理** Tab） |
| Status | `process-status.json`（`state` / `phase` / `selectedDomains` / `selectedLocales` / `localeCount` / `errorCount` / `warningCount`）；event `catalog-process-status-changed` |
| Validation summary | `validation-summary.json`（`state: passed\|failed`；`selectedDomains` / `localeCount`；`domains.*.errors/warnings`；`totals.errorCount`） |
| Clean manifest | `clean-manifest.json`（`selectedDomains` / `selectedLocales` / `localeCount` / `rowCounts`） |
| Outputs | `areas/sections/{sectionSlug}.json`（含 maps 表）、`areas/section-index.json`、`areas/map-records.json`；`item-bases/{categorySlug}.json`；`skills/gems.json`；`modifiers/families.json` + `modifiers/tiers.json` |
| Area discovery | `Act` 列出 section（Act_1…4 + 3 interlude）；各 section 頁 **Area / N** 表格的 `WorldAreas` 連結為 map slug；不再從 Act 索引抓 Ascendancy/Crafting 等 junk |
| Identity | area map slug、skill slug、item `item_slug`、modifier `mod_families`；tier 列用 deterministic `rowKey` |

Fetch 與 clean **互斥**（同一時間只允許一個背景 job）。

## Poe2DB Generate Candidate DB Contract

生成步讀 **`data/stage/clean/`**，產生 **`data/stage/catalog.db`**。這個 DB 是 Catalog Dev 的工作副本，可被瀏覽、人工編輯與重跑 diff；生成步不得 replace runtime **`data/catalog.db`**。

| 項目 | 規則 |
|------|------|
| Candidate DB | `data/stage/catalog.db` |
| Staging JSON | 可作為生成內部中間結果保存在 `data/stage/publish/staging-json/` |
| Runtime safety | 生成步不寫 `data/catalog.db`；legacy catalog JSON 已移除 |
| Catalog Dev edit | Catalog Dev 編輯寫候選 DB；發布前可重新跑 DB 對比 |
| Areas | 以 `areasInfo_zh-TW.json` 為結構基準；嘗試讀 `areasInfo_zh-CN.json` / `areasInfo_en.json` 補 localized hint / reward text，缺檔或缺 id 時寫空字串 |

## Poe2DB Diff Contract (I029-03)

Diff 以 **`data/catalog.db`**（目前 runtime catalog）為 baseline，對比 **`data/stage/catalog.db`** candidate，產出 **`data/stage/diff/`**（gitignore）。Diff scope **只限 DB vs DB**；不直接比較 raw / cleaned JSON。

| 項目 | 規則 |
|------|------|
| Baseline export | Rust `catalog_baseline_export` 讀 runtime `data/catalog.db` → `baseline-snapshot.json` |
| Orchestrator | `scripts/poe2db/diff_poe2db_catalog.mjs`（`npm.cmd run diff:poe2db` / `diff:poe2db:smoke`；Catalog Dev **資料管理 → 對比** Tab） |
| Artifacts | `diff-report.json`（machine-readable）、`diff-summary.md`、`diff-status.json` |
| Publish gate | `publishGate: passed \| blocked`；diff `error` 或發布前 DB 檢查失敗 → blocked；清理 validation summary 不直接 blocking |
| Areas 配對 | stable area id / poe2db slug；candidate DB areas 使用 `catalog_area_*` + `catalog_localized_text.resource = areas` |

Fetch、clean、generate、diff、publish **互斥**。

## Poe2DB Publish Contract (I029-04 successor)

發布將 **`data/stage/catalog.db`** replace 到 runtime **`data/catalog.db`**；發布前必須自動備份舊 DB 到 **`data/stage/catalog.db.backup`**，發布結果寫入 **`data/stage/publish/`**。僅 **Catalog Dev 資料管理 → 發布** 觸發（無 npm CLI）。

| 項目 | 規則 |
|------|------|
| Gate | `publishGate: passed` + 人工確認；必要時可保留 force，但 force 也必須先備份 |
| Backup | replace 前移動 runtime `data/catalog.db` → `data/stage/catalog.db.backup` |
| Publish | atomic-ish replace candidate DB → `data/catalog.db`（同 filesystem move/copy + verify） |
| Staging shape | 若生成內部需要 JSON，使用 catalog schema 1.0 envelope：`{ schemaVersion, sourceLocale, locales, rows }` |
| DB content | skills / bases / modifiers 保持 normalized tables + `catalog_localized_text`；areas 使用 schema 1.0 stable-id tables + `catalog_localized_text.resource = areas` |
| Areas | 生成 candidate DB 時以 `areasInfo_zh-TW.json` 為結構基準寫入 `catalog_area_sections` / `catalog_area_entries` / `catalog_area_rewards`；其他 locale 檔存在則讀對應 hint / reward 字串，缺檔或缺 id 則寫空字串 |
| Artifacts | `data/stage/publish/publish-report.json`、`publish-status.json` |

## Shared Types

```ts
type LocaleCode = "zh-TW" | "zh-CN" | "en";

type LocalizedText = {
  sourceLocale: LocaleCode;
  values: Partial<Record<LocaleCode, string>>;
};

type LocalizedStringList = {
  sourceLocale: LocaleCode;
  values: Partial<Record<LocaleCode, string[]>>;
};

type SourceMetadata = {
  sourceLocale: LocaleCode;
  source: string;
  sourceUrl?: string;
  sourcePage?: string;
  importedAt?: string;
};
```

`LocalizedText` resolves with the shared resolver:

1. `values[displayLocale]`
2. `values[fallbackLocale]`
3. `values[sourceLocale]`
4. first non-empty value
5. `""`

Identity fields, order fields, relationships, priority, numeric requirements and completion state are **not localized text**.

## Areas info (per-locale)

Overlay 作者內容（hint、townHint、rewards）按語系分檔：`data/areasInfo_{locale}.json`（例如 `areasInfo_zh-TW.json`）。檔內 hint / reward 為 **plain string**；語系由檔名表示，不用 top-level `sourceLocale` 或 LocalizedText envelope。Catalog Dev 生成 candidate DB 時，`zh-TW` 檔是結構基準；其他語系檔若不存在或缺少同 id，對應 localized row 以空字串補齊。

Area id 來源優先序：

1. **poe2db page slug**：locale-independent URL path 最後一段，例如 `The_Riverbank`。
2. poe2db 頁內 game id（如 `G1_1`）：保存在 **catalog** 診斷欄位，不在 areasInfo 檔重複。
3. 尚未對上 poe2db：`_dev_pending:<slug>`，待 Catalog Dev / validation 標記。

poe2db links：`https://poe2db.tw/{localePath}/{id}`（`zh-TW → tw`、`zh-CN → cn`、`en → us`）。

Conceptual shape (`areasInfo_zh-TW.json`):

```json
{
  "schemaVersion": 2,
  "locale": "zh-TW",
  "sections": [
    {
      "id": "Act_1",
      "order": 1,
      "town": {
        "id": "Clearfell_Encampment",
        "defaultHint": ""
      },
      "maps": [
        {
          "id": "The_Riverbank",
          "order": 1,
          "hint": "",
          "townHint": "",
          "rewards": []
        }
      ]
    }
  ]
}
```

Display names 與 clientAliases 仍由 catalog 提供；詳見 [AREAS_JSON.md § Areas info](./AREAS_JSON.md#areas-info-v2per-locale-file)。

### Area Identity

| Field | Localized | Purpose |
|-------|-----------|---------|
| `sections[].id` | No | Stable section identity, e.g. `act1`; replaces display-only section name as identity. |
| `sections[].order` | No | UI and import order. |
| `town.id` / `maps[].id` | No | Stable area identity used by loader, profile state, collection task ids and build references; use poe2db slug when matched. |
| `town.sourceIds` / `maps[].sourceIds` | No | External source ids, such as `poe2dbSlug` and page `Id`. |
| `town.displayName` / `maps[].displayName` | Yes | UI label after locale resolution. |
| `town.clientAliases` / `maps[].clientAliases` | Yes, list per locale | Optional extra raw aliases from `Client.txt` when aliases differ from `displayName`. |
| `maps[].order` | No | Order inside section. |

Rules:

- Lookup index is built from all `displayName.values[*]` plus optional `clientAliases.values[*]`.
- `clientAliases` should only contain extra names that differ from `displayName` values, such as old names, punctuation variants, or game-log-specific strings.
- A raw `Client.txt` lookup string must map to exactly one area id across all locales.
- Display name can be used for lookup, but resolved display text must never be persisted as the only identity.
- Legacy `town.name` / `maps[].name` should be matched against poe2db `/tw/Act` and area pages across `tw` / `cn` / `us`; matched records use poe2db slug as `id`, while unmatched records use `manual:` / `_dev_pending:` ids until resolved.
- Town remains a section special area, but `town.id` participates in the same lookup index as maps.

### Poe2DB Source Contract

poe2db area pages are the preferred source for area ids and display names:

| Source | Use |
|--------|-----|
| `/tw/Act` | Section / act entry discovery and ordering seed. |
| `/tw/{slug}` | `displayName.zh-TW` and Traditional Chinese page data. |
| `/cn/{slug}` | `displayName.zh-CN`. |
| `/us/{slug}` | `displayName.en`. |
| Page path `{slug}` | Primary area `id` and `sourceIds.poe2dbSlug`. |
| Page `Id: ...` | `sourceIds.poe2dbGameId` for diagnostics / validation. |

For example, `The_Riverbank` is shared by `/tw/The_Riverbank`, `/cn/The_Riverbank` and `/us/The_Riverbank`; the localized page names are `河岸`, `污流河畔` and `The Riverbank`, and the page exposes `Id: G1_1`.

### Area Text Fields

| Legacy field | Schema 1.0 field | Localized | Notes |
|----------|-------------|-----------|-------|
| `town.defaultHint` | `town.defaultHint` | Yes | Used when town has no previous-map town hint. |
| `maps[].hint` | `maps[].hint` | Yes | Map hint shown on the map itself. |
| `maps[].townHint` | `maps[].townHint` | Yes | Previous-map hint shown after entering its town. |
| `maps[].rewards[].label` | `maps[].rewards[].label` | Yes | Reward label. |
| `maps[].rewards[].text` | `maps[].rewards[].text` | Yes | Reward description. |

Empty string is valid and means “no authored text”; missing locale falls back via shared resolver.

## Rewards

Conceptual shape:

```ts
type AreaRewardLocaleRecord = {
  id: string;
  label: LocalizedText;
  text: LocalizedText;
  priority: "" | "Q" | "M" | "H" | "O";
  completionKey?: string;
  tags?: string[];
};
```

| Field | Localized | Purpose |
|-------|-----------|---------|
| `id` | No | Stable reward identity within an area. |
| `label` | Yes | Player-visible category, including season reward labels. |
| `text` | Yes | Player-visible reward description. |
| `priority` | No | Existing display / collection priority. |
| `completionKey` | No | Optional stable collection identity; defaults to `{areaId}:{rewardId}`. |
| `tags` | No | Optional maintenance tags such as `season`, `town`, `quest`. |

Migration rules:

- Existing reward `label` and `text` migrate to localized values with `sourceLocale: "zh-TW"`.
- Existing `priority` is preserved unchanged.
- Existing collection task identity should migrate away from hashing localized text; I030-04 should prefer `{areaId}:{rewardId}` or explicit `completionKey`.
- Legacy label `Season` still normalizes to `赛季奖励` before migration, then becomes localized reward label.

Town reward filtering should not rely on localized display text long term. Schema 1.0 should use stable metadata (`tags` or relationship to town id) when available.

## Skills

Existing gem JSON rows already use poe2db page slug as `slug` and `source_url`, e.g. `Boneshatter` maps to `/tw/Boneshatter`, `/cn/Boneshatter` and `/us/Boneshatter`. Schema 1.0 keeps that slug as stable identity and stores page metadata separately.

```ts
type SkillGemLocaleRecord = {
  resource: "skill_gems" | "support_gems" | "lineage_support_gems" | "spirit_gems";
  slug: string;
  sourceIds: {
    poe2dbSlug: string;
    poe2dbGemId?: string;
    poe2dbBaseType?: string;
  };
  displayName: LocalizedText;
  gemClass?: LocalizedText;
  tags?: string[];
  source: SourceMetadata;
  raw: Record<string, unknown>;
};
```

| Existing field | Schema 1.0 treatment |
|----------------|-----------------|
| `slug` | Stable identity; should equal poe2db page slug such as `Boneshatter`. |
| `source_url` | Source page for current locale; schema 1.0 derives locale links as `https://poe2db.tw/{tw|cn|us}/{slug}`. |
| poe2db `Id` / `BaseType` | Store as `sourceIds.poe2dbGemId` / `sourceIds.poe2dbBaseType` when scraped. |
| `name` | `displayName.values["zh-TW"]`. |
| `gem_class` | Localized if shown to player; otherwise keep raw for compatibility. |
| `source_page`, `source_url` | `source.sourcePage`, `source.sourceUrl`. |
| Numeric requirement / reservation fields | Not localized. |
| Requirement / reservation prose | Localized text if surfaced directly; otherwise raw compatibility field. |

Example source contract:

| Source | Use |
|--------|-----|
| `/tw/Boneshatter` | `displayName.zh-TW` (`碎骨`) and Traditional Chinese skill text. |
| `/cn/Boneshatter` | `displayName.zh-CN` (`七伤破`) and Simplified Chinese skill text. |
| `/us/Boneshatter` | `displayName.en` (`Boneshatter`) and English skill text. |
| Page path `Boneshatter` | `slug` / `sourceIds.poe2dbSlug`. |
| Page `Id` / `BaseType` | Diagnostics and validation, not primary identity unless slug is missing. |

## Item Bases

Item base data has two source layers:

1. category page slug, e.g. `Claws`, shared by `/tw/Claws`, `/cn/Claws`, `/us/Claws`;
2. individual base item slug inside that page, e.g. existing `item_slug: "Crude_Claw"`.

Schema 1.0 uses `item_slug` as the base item id and category page slug as the category id/source page. If `item_slug` is missing, use a deterministic generated id only as a temporary fallback.

```ts
type ItemBaseLocaleRecord = {
  id: string;
  sourceIds: {
    poe2dbItemSlug: string;
    poe2dbCategorySlug: string;
  };
  displayName: LocalizedText;
  groupName: LocalizedText;
  category: LocalizedText;
  categorySlug?: string;
  attributeCategory?: LocalizedText;
  attributeCode?: string;
  requirements: {
    level?: number;
    strength?: number;
    dexterity?: number;
    intelligence?: number;
  };
  source: SourceMetadata;
};
```

Identity rule:

1. Use `item_slug` if non-empty.
2. Store `category_slug` as `sourceIds.poe2dbCategorySlug`; derive source links as `https://poe2db.tw/{tw|cn|us}/{category_slug}`.
3. Read display names by matching the item row inside the category page across locales.
4. Else use deterministic generated id from `group + category + name + requirement_level` and flag it for Catalog Dev review.
5. DB surrogate integer ids remain storage implementation details, not cross-file identity.

Example source contract:

| Source | Use |
|--------|-----|
| `/tw/Claws` | category display (`爪`) and item display names like `簡陋爪`. |
| `/cn/Claws` | category display (`爪类`) and item display names like `粗制利爪`. |
| `/us/Claws` | category display (`Claws`) and item display names like `Crude Claw`. |
| Existing `item_slug` | primary item base id, e.g. `Crude_Claw`. |
| Existing `category_slug` | source page id, e.g. `Claws`. |

## Modifiers

Modifiers do not reliably have one human-facing page per explicit mod row in the current data. For this project, the stable identity is the **modifier family id** (for example `Dexterity`, `FireResistance`, `MovementVelocity`). Individual tier rows remain details under a family and source category, not primary catalog identities for builds or gear plans.

Modifiers need three levels:

1. source page / category identity, such as `Modifiers` or `Claws#ModifiersCalc`;
2. modifier family id, used as the stable id and build reference id;
3. individual tier rows, used for recommendation details and validation only.

```ts
type ModifierFamilyLocaleRecord = {
  id: string;
  displayName: LocalizedText;
  sourceIds: {
    poe2dbFamilyId: string;
  };
};

type ModifierTierLocaleRecord = {
  familyId: string;
  sourceIds: {
    poe2dbSourcePage: string;
    poe2dbCategorySlug?: string;
    rowKey: string;
  };
  groupName: LocalizedText;
  category: LocalizedText;
  sourceType: string;
  sourceTitle?: LocalizedText;
  generationType: LocalizedText;
  generationTypeId?: string;
  tier: string;
  tierNumber: number;
  requirementLevel?: number;
  displayName?: LocalizedText;
  modText: LocalizedText;
  tags?: string[];
  source: SourceMetadata;
};
```

| Existing field | Schema 1.0 treatment |
|----------------|-----------------|
| `mod_families` | Primary stable modifier family id; if multiple families appear, split and create one family relation per id. |
| `name` | Optional localized display name. |
| `mod_text` | Localized player-visible modifier text. |
| `generation_type` | Localized display; `generation_type_id` is stable if present. |
| `tier_number`, `requirement_level` | Not localized. |
| `source` | Source page / anchor; e.g. `https://poe2db.tw/tw/Claws#ModifiersCalc`. |
| `category_slug` | poe2db item category slug; used to derive `/tw|cn|us/{category_slug}#ModifiersCalc`. |

Identity rule:

1. Primary id is modifier family id from `mod_families`.
2. Build JSON and gear plans should reference modifier families, not tier rows.
3. Tier rows get deterministic `rowKey` from non-localized fields:
   `category_slug + source_type + generation_type_id/generation_type + tier_number + mod_families + requirement_level + spawn_no`.
4. Do not use localized `name` or localized `mod_text` in family id or row key; they can change by locale or translation update.

Example source contract:

| Source | Use |
|--------|-----|
| `/tw/Modifiers`, `/cn/Modifiers`, `/us/Modifiers` | Global modifier category discovery and localized navigation labels. |
| `/tw/Claws#ModifiersCalc` | Traditional Chinese modifier rows for Claws. |
| `/cn/Claws#ModifiersCalc` | Simplified Chinese modifier rows for Claws. |
| `/us/Claws#ModifiersCalc` | English modifier rows for Claws. |
| `mod_families` | Stable family ids such as `Dexterity`; this is the primary modifier id used by build / gear references. |
| Deterministic row key | Detail id for tier rows only; not a build reference id. |

## Loader Contract

Rust loaders should expose typed, resolved contracts for runtime use, while preserving raw localized data for Catalog Dev.

### Overlay

Overlay needs resolved display data:

```ts
type ResolvedAreaEventCatalogData = {
  areaId: string;
  displayName: string;
  sectionId: string;
  sectionDisplayName: string;
  hint: string;
  townHint?: string;
  rewards: Array<{
    id: string;
    label: string;
    text: string;
    priority: string;
    completionKey: string;
  }>;
};
```

### BD Manager

BD Manager needs both resolved labels and stable refs for editing build catalog references:

```ts
type ResolvedGearCatalogOption = {
  id: string;
  label: string;
  groupId: string;
  groupLabel: string;
  categoryId: string;
  categoryLabel: string;
};
```

### Catalog Dev

Catalog Dev browse IPC（`load_catalog_dev_browse_summary` / `load_catalog_dev_browse_detail`；僅 `poe2-catalog-dev`）讀取契約：

| Domain | Primary source | Locale display | Overlay content |
|--------|----------------|----------------|-----------------|
| `areas` | `catalog.db` schema 1.0 area tables + `catalog_localized_text.resource = areas` | `catalog_localized_text`；空字串時顯示空內容，名稱缺則 stable id fallback | hint / townHint / rewards from candidate/runtime DB |
| `skills` | `data/catalog.db` (`skill_gems` 等) | `catalog_localized_text`；缺則 legacy name 欄 | — |
| `item-bases` | `catalog.db` (`item_bases`) | 同上 | — |
| `modifiers` | `catalog.db` (`modifiers`) | 同上 | — |

Request shape（TS `CatalogDevBrowseRequest` / `CatalogDevBrowseDetailRequest`）：`domain` + `locale`（`zh-TW` / `zh-CN` / `en`）+ `source`（`runtime` / `candidate`）；detail 另需 `entryId`、areas 可選 `sectionId`。

Catalog Dev **不再**使用 legacy `loadAreasCatalogSummary`（name 表）或 per-tab locale selector；資料管理 Edit tab 使用右上角全域 locale 與 `data/stage/catalog.db` candidate source。Overlay / BD Manager 仍走 I030-04 前既有路徑。

未來 diagnostics（missing locale、alias collision）契約：

```ts
type CatalogLocaleDiagnostics = {
  missingLocales: Array<{
    recordType: string;
    recordId: string;
    field: string;
    locale: LocaleCode;
  }>;
  aliasCollisions: Array<{
    alias: string;
    areaIds: string[];
  }>;
};
```

Diagnostics rules:

- Alias collisions are validation errors and should warn/error in logs.
- Missing localized display text is not a runtime error; Overlay falls back silently.
- Catalog Dev should surface missing locales explicitly for maintainers（I027-03 診斷 tab 目前僅 pending area count；完整 diagnostics 可後續擴充）。

## SQLite Schema 1.0 Direction

`catalog.db` schema 1.0 is current. `schema_version.version = 5` is only the internal SQLite migration number. The remaining work should preserve normalized tables and connect Overlay / BD Manager display loaders to locale-aware data rather than duplicating whole JSON blobs.

Recommended direction:

| Concern | Direction |
|---------|-----------|
| Area identity | Add stable ids to sections, towns, maps; prefer poe2db page slug for area ids and keep source ids for diagnostics. |
| Localized text | Store localized values either in per-domain translation tables or JSON text columns with clear indexes for lookup-critical fields. |
| Client.txt aliases | Build lookup index from localized display names plus optional aliases; if normalized into SQL, use `area_lookup_names(area_id, locale, name, kind)` with `kind = displayName | alias` and globally unique lookup name. |
| Rewards | Stable reward id + localized label/text + non-localized priority/completion key. |
| Skills | Use poe2db skill page slug as `slug`; preserve page `Id` / `BaseType` in `sourceIds`. |
| Item bases | Use `item_slug` as item id and `category_slug` as source page id. |
| Modifiers | Use modifier family id as primary id; tier rows keep non-localized row keys only for details. |

I030-04 owns the concrete DDL and Rust/TS implementation, but it should satisfy the schema contract in this file.

## Validation Rules

I030-04 / I029 validation should enforce:

- Supported locale codes only.
- Every localized field has a valid `sourceLocale`.
- `values[sourceLocale]` exists unless the field is intentionally empty.
- No `Client.txt` alias maps to more than one area id.
- Area ids and reward ids are stable and unique in their scope.
- Reward `priority` remains one of `""`, `Q`, `M`, `H`, `O`.
- Loader contracts never expose display names as identity.

## Migration Handoff

I030-04 should migrate existing data with these defaults:

| Current data | Migration default |
|--------------|-------------------|
| `areas.json` strings | `sourceLocale: "zh-TW"`, value under `zh-TW`. |
| `town.name` / `maps[].name` | Match to poe2db slug; migrate to `id = poe2dbSlug`, `displayName.zh-TW`, and source links. If unmatched, use `manual:` / `_dev_pending:` id. |
| `sections[].name` | Section id if already stable-like; otherwise derive from `/tw/Act` entry or generated id plus display name. |
| rewards | generated reward id; localized `label` / `text`; preserve priority. |
| gem `slug` | stable id and poe2db page slug; fetch `/tw|cn|us/{slug}` for display names. |
| item base `item_slug` | stable id; `category_slug` gives source page. |
| modifier families | `mod_families` values become primary modifier ids; localized names/text become display values only. |
| modifier tier rows | deterministic row key from category/source/type/tier/family/spawn fields; not used as build reference ids. |
| gem/base/modifier names | localized `zh-TW` values; I030-04 / I029 can fill `zh-CN` / `en` from poe2db pages. |
| DB integer ids | storage-only; do not use as persisted cross-file identity. |
