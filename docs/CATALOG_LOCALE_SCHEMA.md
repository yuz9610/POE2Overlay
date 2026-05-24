# Catalog Locale Schema

> **文檔目的**：本文件是 catalog domain data 多語 schema 的單一真相來源，定義 areas、Client.txt aliases、rewards、skills、item bases、modifiers 的 stable identity、localized fields、fallback 與 loader contract。
> **不負責**：全鏈路 locale ownership 與 shared resolver 規則見 [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)；現行 `areas.json` v1 顯示語意見 [AREAS_JSON.md](./AREAS_JSON.md)；實際 SQLite DDL 見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；Build JSON catalog references 見 [BUILD_JSON.md](./BUILD_JSON.md) 與 I030-07。

本文件描述 **I030 catalog multilingual schema vNext**。它是 I030-04 migration 與 loader/display 實作的 contract；目前 repo 的 runtime code 與 `data/catalog.db` 仍是 v2 / v1 data shape。

## Schema Goals

Catalog 多語 schema 要同時滿足四件事：

| 目標 | 規則 |
|------|------|
| Stable identity | 優先使用 poe2db locale-independent page slug 作為 id；所有 record 都有不隨顯示語言改變的 id / slug / key。 |
| Client.txt lookup | `displayName` 是預設 lookup name；只有與顯示名不一致的 `Client.txt` 原文才進 optional aliases。 |
| Localized display | 玩家可見 domain text 使用 shared locale resolver。 |
| Migration safety | 現有繁中資料可無損升級為 `sourceLocale: "zh-TW"`。 |

Supported locale set follows [LOCALE_ARCHITECTURE.md](./LOCALE_ARCHITECTURE.md)：`zh-TW`、`zh-CN`、`en`。

## Poe2DB Staging Contract (I029-01)

poe2db 抓取 orchestration 產物寫入 **`data/poe2db-staging/`**（gitignore；**不是** runtime SOT）。**Smoke test** 使用獨立目錄 **`data/poe2db-test/staging/`**（不與 full pipeline 共用）。I029-02 從此目錄清洗，不再重新決定 URL 或 locale mapping。

| 項目 | 規則 |
|------|------|
| Locale path | `zh-TW → tw`、`zh-CN → cn`、`en → us`（與上文 poe2db links 一致） |
| Orchestrator | `scripts/fetch_poe2db_catalog.ps1`（預設 `-SmokeTest`；`-Full` 全量；`-Domains areas,skills,...` 選域；`-Locales zh-TW,zh-CN,en` 選語系；`-Resume` 略過已完整 artifact） |
| Status / manifest | `fetch-status.json`、`fetch-manifest.json` 含 `selectedDomains`、`resume`、`skippedCount`、`discoveredTotal`、`completedCount`、`fetchFailureCount`、`parseFailureCount`；manifest 含 `locales` |
| Artifact envelope | 每檔 `{ meta, rows }`；areas 另含 `section-index.{locale}.json`、`sections/{SectionSlug}.{locale}.json`（Area 表）、`pages/{mapSlug}.{locale}.json` |
| Domains | `areas/`、`skills/`、`item-bases/`、`modifiers/`（見 task doc smoke 代表頁） |

Smoke 代表 slug：`The_Riverbank`、`Boneshatter`、`Claws`、`Modifiers` / `Claws#ModifiersCalc`。

## Poe2DB Normalized Output Contract (I029-02)

清洗／校驗 orchestration 讀取 **`data/poe2db-staging/`**（smoke：`data/poe2db-test/staging/`），寫入 **`data/poe2db-normalized/`**（smoke：`data/poe2db-test/normalized/`；gitignore；**不是** runtime SOT）。I029-03 從 normalized JSON 與 validation summary 產 diff，不再解析 raw staging envelope。

| 項目 | 規則 |
|------|------|
| Orchestrator | `scripts/process_poe2db_catalog.mjs`（`npm.cmd run process:poe2db:smoke` 或 `process:poe2db`；`--domains` / `--locales` 局部清洗；Catalog Dev Pipeline **清洗** Tab） |
| Status | `process-status.json`（`state` / `phase` / `selectedDomains` / `selectedLocales` / `localeCount` / `errorCount` / `warningCount`）；event `catalog-process-status-changed` |
| Validation summary | `validation-summary.json`（`state: passed\|failed`；`selectedDomains` / `localeCount`；`domains.*.errors/warnings`；`totals.errorCount`） |
| Clean manifest | `clean-manifest.json`（`selectedDomains` / `selectedLocales` / `localeCount` / `rowCounts`） |
| Outputs | `areas/sections/{sectionSlug}.json`（含 maps 表）、`areas/section-index.json`、`areas/map-records.json`；`item-bases/{categorySlug}.json`；`skills/gems.json`；`modifiers/families.json` + `modifiers/tiers.json` |
| Area discovery | `Act` 列出 section（Act_1…4 + 3 interlude）；各 section 頁 **Area / N** 表格的 `WorldAreas` 連結為 map slug；不再從 Act 索引抓 Ascendancy/Crafting 等 junk |
| Identity | area map slug、skill slug、item `item_slug`、modifier `mod_families`；tier 列用 deterministic `rowKey` |

Fetch 與 process **互斥**（同一時間只允許一個背景 job）。

## Poe2DB Diff Contract (I029-03)

Diff 以 **`data/catalog.db`**（目前 runtime catalog）為 baseline，對比 **`data/poe2db-normalized/`** candidate（smoke：`data/poe2db-test/normalized/`），產出 **`data/poe2db-diff/`**（smoke：`data/poe2db-test/diff/`；gitignore）。

| 項目 | 規則 |
|------|------|
| Baseline export | Rust `catalog_baseline_export` 讀 `catalog.db` → `baseline-snapshot.json` |
| Orchestrator | `scripts/diff_poe2db_catalog.mjs`（`npm.cmd run diff:poe2db` / `diff:poe2db:smoke`；Catalog Dev **資料管理 → 對比** Tab） |
| Artifacts | `diff-report.json`（machine-readable）、`diff-summary.md`、`diff-status.json` |
| Import gate | `importGate: passed \| blocked`；validation 非 `passed` 或 diff `error` → blocked |
| Areas 配對 | normalized map **slug** ↔ catalog.db `area_maps.name` 經 `displayName.values['zh-TW']`；hints/rewards 不在 I029-03 scope |

Fetch、process、diff、import **互斥**。

## Poe2DB Import Contract (I029-04)

Import 將 **`data/poe2db-normalized/`**（smoke：`data/poe2db-test/normalized/`）轉為 **`data/poe2db-import/staging-json/`**（smoke：`data/poe2db-test/import/staging-json/`；v2 runtime shape），再 **更新 `catalog.db`**（smoke：**`data/poe2db-test/catalog.db`**，不修改 runtime **`data/catalog.db`**）；**不修改 `data/` 既有 legacy JSON**。一般匯入需 gate 通過；**`force: true` 可略過 gate**。僅 **Catalog Dev 資料管理 → 導入** Tab 觸發（無 npm CLI）。

| 項目 | 規則 |
|------|------|
| Gate | 一般：`validation-summary.json` passed + `importGate: passed` + warnings 確認；**`force: true` 可略過** |
| Orchestrator | `scripts/import_poe2db_catalog.mjs`（Catalog Dev **資料管理 → 導入** Tab；Rust 接續寫 `catalog.db`） |
| DB reimport | Rust 自 staging JSON 呼叫 `import_resource_from_path`；**smoke → `data/poe2db-test/catalog.db`**；full → **`data/catalog.db`**；areas 仍為 match-report only |
| Areas | **match-report only**；不修改 `areas.json` hints/rewards（I030-04 前保守策略） |
| Artifacts | `data/poe2db-import/import-report.json`、`import-status.json` |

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

## Areas JSON vNext

Area id 來源優先序：

1. **poe2db page slug**：使用 locale-independent URL path 最後一段，例如 `https://poe2db.tw/tw/The_Riverbank`、`/us/The_Riverbank`、`/cn/The_Riverbank` 共用的 `The_Riverbank`。
2. poe2db 頁內 game id：如 `G1_1`，保存為 `sourceIds.poe2dbGameId`，不用作主 id，因為 page slug 更適合人讀、diff、link 回 poe2db。
3. 手工 / dev pending entry：若尚未對上 poe2db，使用 `manual:<slug>` 或 `_dev_pending:<slug>`，並在 Catalog Dev / validation 中標記待對應。

poe2db links 由 `id` 與 locale 組合：`https://poe2db.tw/{localePath}/{id}`，其中 locale path mapping 是 `zh-TW -> tw`、`zh-CN -> cn`、`en -> us`。

Conceptual JSON shape:

```json
{
  "schemaVersion": 2,
  "sourceLocale": "zh-TW",
  "sections": [
    {
      "id": "act1",
      "displayName": {
        "sourceLocale": "zh-TW",
        "values": { "zh-TW": "ACT1", "en": "Act 1" }
      },
      "order": 1,
      "town": {
        "id": "clearfell-encampment",
        "sourceIds": {
          "poe2dbSlug": "Clearfell_Encampment"
        },
        "displayName": {
          "sourceLocale": "zh-TW",
          "values": {
            "zh-TW": "皆伐營地",
            "zh-CN": "皆伐营地",
            "en": "Clearfell Encampment"
          }
        },
        "clientAliases": [],
        "defaultHint": {
          "sourceLocale": "zh-TW",
          "values": { "zh-TW": "" }
        }
      },
      "maps": [
        {
          "id": "The_Riverbank",
          "sourceIds": {
            "poe2dbSlug": "The_Riverbank",
            "poe2dbGameId": "G1_1"
          },
          "displayName": {
            "sourceLocale": "zh-TW",
            "values": {
              "zh-TW": "河岸",
              "zh-CN": "污流河畔",
              "en": "The Riverbank"
            }
          },
          "clientAliases": [],
          "order": 1,
          "hint": {
            "sourceLocale": "zh-TW",
            "values": { "zh-TW": "" }
          },
          "townHint": {
            "sourceLocale": "zh-TW",
            "values": { "zh-TW": "" }
          },
          "rewards": []
        }
      ]
    }
  ]
}
```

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
- Existing v1 `town.name` / `maps[].name` should be matched against poe2db `/tw/Act` and area pages across `tw` / `cn` / `us`; matched records use poe2db slug as `id`, while unmatched records use `manual:` / `_dev_pending:` ids until resolved.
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

| v1 field | vNext field | Localized | Notes |
|----------|-------------|-----------|-------|
| `town.defaultHint` | `town.defaultHint` | Yes | Used when town has no previous-map town hint. |
| `maps[].hint` | `maps[].hint` | Yes | Map hint shown on the map itself. |
| `maps[].townHint` | `maps[].townHint` | Yes | Previous-map hint shown after entering its town. |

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

Town reward filtering should not rely on localized display text long term. vNext may preserve existing label-prefix behavior for compatibility, but new data should use stable metadata (`tags` or relationship to town id) when available.

## Skills

Existing gem JSON rows already use poe2db page slug as `slug` and `source_url`, e.g. `Boneshatter` maps to `/tw/Boneshatter`, `/cn/Boneshatter` and `/us/Boneshatter`. vNext keeps that slug as stable identity and stores page metadata separately.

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

| Existing field | vNext treatment |
|----------------|-----------------|
| `slug` | Stable identity; should equal poe2db page slug such as `Boneshatter`. |
| `source_url` | Source page for current locale; vNext derives locale links as `https://poe2db.tw/{tw|cn|us}/{slug}`. |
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

vNext uses `item_slug` as the base item id and category page slug as the category id/source page. If `item_slug` is missing, use a deterministic generated id only as a temporary fallback.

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

| Existing field | vNext treatment |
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

Catalog Dev needs raw localized maps and diagnostics:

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
- Catalog Dev should surface missing locales explicitly for maintainers.

## SQLite vNext Direction

`catalog.db` v2 remains current until I030-04. The vNext DDL should preserve normalized tables and add locale-aware tables rather than duplicating whole JSON blobs.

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
