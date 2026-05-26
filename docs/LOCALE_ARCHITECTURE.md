# Locale Architecture

> **文檔目的**：本文件是全鏈路多語言架構的單一真相來源，定義 locale 概念、Client.txt identity lookup、fallback、shared resolver、三 app 責任與後續 schema task 邊界。
> **不負責**：具體 catalog 多語 schema 見 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)；現行 areas / DB schema 見 [AREAS_JSON.md](./AREAS_JSON.md)、[CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；Build JSON schema 見 [BUILD_JSON.md](./BUILD_JSON.md) 與 I030-07；UI 固定文案 i18n 見 I030-08。

## 目標

I030 的多語言目標不是把所有文字塞進同一套翻譯框架，而是拆成兩層：

| 層 | 範圍 | Resolver |
|----|------|----------|
| Domain data localization | areas、catalog、skills、item bases、modifiers、build 中的 catalog references | Shared locale resolver（Rust / TS 對齊語意） |
| UI chrome i18n | 按鈕、設定、錯誤訊息、固定標題、空狀態文案 | I030-08 已實作 `react-i18next`（每 binary 獨立 i18next instance；resource 在 `src/i18n/`；fallback `<選擇> → zh-TW → en → key`） |

兩層共享 locale setting 與 fallback policy，但 **catalog/build domain data 不 migrate 到 i18n resource files**。

## Locale concepts

| 名稱 | 說明 |
|------|------|
| `displayLocale` | 使用者希望 UI / data 顯示的語言。 |
| `fallbackLocale` | `displayLocale` 缺資料時優先 fallback 的語言。 |
| `sourceLocale` | 某筆資料原始撰寫或匯入時的語言。 |
| `clientLocale` | `Client.txt` 實際輸出的區域名語言；可能是 `zh-CN`、`zh-TW` 或 `en`。 |
| `identity` | catalog record 的穩定 ID，不隨顯示語言改變。 |
| `localizedText` | domain data 中可依 locale resolve 的文字值。 |

Supported locale set for I030 v1：

```text
zh-TW
zh-CN
en
```

## Runtime locale resolution

I030 v1 使用明確設定，暫不自動採用 OS locale。

Resolution order：

1. `settings.locale`（未來設定欄位；若尚未存在，使用 app default）
2. app default：`zh-TW`
3. field-level fallback：`fallbackLocale`
4. record `sourceLocale`
5. first available non-empty localized value
6. empty string（不得 crash）

Pseudo contract：

```ts
type LocaleCode = "zh-TW" | "zh-CN" | "en";

type LocaleContext = {
  displayLocale: LocaleCode;
  fallbackLocale: LocaleCode;
};

type LocalizedText = {
  sourceLocale: LocaleCode;
  values: Partial<Record<LocaleCode, string>>;
};
```

The shared resolver must keep the same behavior in Rust and TypeScript:

```ts
resolveLocalizedText(value, localeContext)
```

Resolution order:

1. `value.values[displayLocale]`
2. `value.values[fallbackLocale]`
3. `value.values[value.sourceLocale]`
4. first non-empty value
5. `""`

Catalog Dev may surface missing translation diagnostics. Overlay player UI should silently fallback.

## Client.txt area identity

`Client.txt` area names are **lookup aliases**, not display names.

Path of Exile 2 may write `[SCENE] Set Source [...]` in simplified Chinese, traditional Chinese, or English. Therefore areas catalog must support multi-locale aliases that resolve to one stable area identity.

Conceptual shape:

```json
{
  "id": "halani-gates",
  "clientNames": {
    "zh-TW": ["哈拉妮關口"],
    "zh-CN": ["哈拉妮关口"],
    "en": ["Halani Gates"]
  },
  "displayName": {
    "sourceLocale": "zh-TW",
    "values": {
      "zh-TW": "哈拉妮關口",
      "zh-CN": "哈拉妮关口",
      "en": "Halani Gates"
    }
  }
}
```

Lookup flow:

1. Rust parses raw area name from `Client.txt`.
2. catalog loader checks `clientNames` alias index across supported locales.
3. raw area name resolves to stable area id.
4. app display resolves localized fields using `displayLocale`.

Rules:

- UI display name must never be the only lookup key.
- Existing byte-level match behavior remains valid for current data, but vNext schema must allow multiple aliases.
- Alias collisions are schema / validation errors: one raw Client.txt name must not map to multiple area ids.

## App responsibility

| App / layer | Normal mode | Dev / maintenance mode |
|-------------|-------------|------------------------|
| Overlay | Reads areas/catalog/build and displays via shared resolver. | Area card dev edit may write area catalog data; this is the explicit exception to overlay read-only behavior. |
| BD Manager | Reads and writes build JSON. Build domain display is resolved from catalog references where possible. | Does not write catalog data. |
| Catalog Dev | Reads catalog data. | Primary maintenance UI for areas/catalog multilingual data. |
| Rust shared loader | Builds lookup indexes, resolves area identity, exposes typed localized data contracts. | Does not make React UI presentation decisions. |
| UI i18n layer | I030-08 handles fixed UI labels via `react-i18next` (per-binary `language` setting in `config/`). | Does not own catalog/build domain data. |

## Catalog data boundaries

I030-02 owns concrete schema decisions, but I030-01 fixes these architecture rules:

- Catalog records have stable ids.
- `Client.txt` aliases are separate from localized display fields.
- `hint`, `townHint`, reward `label`, reward `text`, skill names, item base names, modifier names and descriptions are domain localized text.
- `priority`, `order`, ids, relationship fields and completion identity are not localized text.
- Town remains a special map entry in UI hierarchy, but schema must preserve the distinction needed for runtime townHint behavior.
- Catalog domain schema includes areas and non-area domains: skills, item bases, modifiers and related source metadata.

## Build JSON boundaries

I030-07 owns concrete Build JSON schema decisions, but I030-01 fixes these architecture rules:

- Build JSON should not carry arbitrary multi-locale copies of free text.
- Only data that comes from catalog should resolve multilingual display through catalog references.
- Build `id` and catalog refs are stable identity fields and are not localized.
- Free-form build-authored fields such as `name`, `overview`, notes, and source descriptions stay authored text unless a future task explicitly localizes UI/content authoring.
- Skill / item base / modifier names should prefer catalog references over copied localized strings.
- Build JSON vNext should support migration from existing v2 without losing current display information.

## Fallback and diagnostics

Runtime fallback must never block gameplay UI.

| Surface | Missing translation behavior |
|---------|------------------------------|
| Overlay | Fallback silently; no noisy player-facing warning. |
| BD Manager | Fallback, optionally show editor diagnostics when editing affected fields. |
| Catalog Dev | Fallback plus explicit missing-locale diagnostics for maintainers. |
| Logs | Warn only for identity / alias collision or impossible lookup; missing display translation is debug/info at most. |

## Task handoff

| Task | Handoff from I030-01 |
|------|---------------------|
| I030-02 | Define catalog multilingual schema for areas, Client.txt aliases, rewards, skills, bases, modifiers and source metadata. |
| I030-04 | Migrate existing data and update Overlay / BD Manager / Catalog Dev read/display paths. |
| I030-07 | Define Build JSON catalog-reference schema; build domain multilingual display comes from catalog, not UI i18n resources. |
| I030-08 | UI chrome i18n via `react-i18next`; per-binary independent `language` setting in `config/{overlay,bd-manager,catalog-dev}-settings.json`; decoupled from catalog data locale (I030-04). |

## Non-goals

- No migration in I030-01.
- No runtime code changes in I030-01.
- No passive schema.
- No poe2db pipeline.
- UI i18n framework (delivered in I030-08) is decoupled from this document; this SOT covers domain data only.
