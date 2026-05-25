# ad-hoc-011 catalog import 全語系

> **文檔目的**：本文件定義 Sprint 7 ad-hoc-011 的 task scope 與驗收。
> **不負責**：areas runtime migration（I030-04）；UI 多語顯示（I030-04）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-011 catalog import 全語系 |
| Parent item | I029 poe2db Catalog 更新流水線 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I029-04 |

## 需求

修改 poe2db **導入**流程：staging JSON 必須包含 **zh-TW、zh-CN、en** 三語 display 欄位；缺任一語系則 **blocking** 拒絕 import。Rust re-import 將多語寫入 `catalog.db` 的 `catalog_localized_text` 表，同時保留 v2 單語欄位（繁中）供現行 loader 使用。

## Scope

- `scripts/poe2db/import/import-util.mjs`：`requireAllLocaleValues`、`writeLocaleCatalogDocument`（schemaVersion 3 envelope）。
- `convert-skills` / `convert-item-bases` / `convert-modifiers`：輸出 v3 staging + 全語系校驗。
- `import_poe2db_catalog.mjs`：傳遞 `selectedLocales` 並在缺語系時失敗。
- Rust `schema.sql` + `migrate.rs`：schema v3、`catalog_localized_text` 表。
- Rust `import_catalog.rs`：解析 v3 envelope、寫入 localized 表。
- `catalog_json_reimport.rs`：row count 支援 v3 envelope。

Non-goals：

- 不修改 runtime `data/` legacy JSON。
- 不強制 areas DB 寫入（areas 仍可寫 v2 staging；runtime areas 仍 v1 至 I030-04）。

## 驗證方式

- `npm.cmd run check:encoding`
- `cargo check`（catalog import 模組）
- 單元邏輯：`import-util` 缺 locale 拋錯

## 成功標準

- Import 在 normalized 缺 zh-CN / en 時 blocked。
- Staging JSON 為 schemaVersion 3，含三語 `displayName`（及 item/mod 相關 localized 欄位）。
- Re-import 後 `catalog_localized_text` 含代表 slug 的三語列。

## 需要同步哪些文檔

- `docs/CATALOG_LOCALE_SCHEMA.md`（Import contract）
- `docs/CATALOG_DB_SCHEMA.md`
- `docs/CATALOG_SQLITE.md`
- `docs/ARCHITECTURE.md`（若 IPC 不變則略）
- `docs/SPRINTS.md`

## 決策記錄

- Staging **schemaVersion 3** envelope：`{ schemaVersion, sourceLocale, locales, rows }`。
- Runtime v2 表欄位仍以 **zh-TW** 填入；多語存 `catalog_localized_text(resource, record_key, field, locale)`。
- Import **blocking** 缺語系（非 validation warning）。

## 成果

**2026-05-24**

- `import-util.mjs`：`requireAllLocaleValues`、`writeLocaleCatalogDocument`（schemaVersion 3）。
- `convert-skills` / `convert-item-bases` / `convert-modifiers`：blocking 三語 + v3 staging envelope。
- Rust `catalog_localized_text` + schema v3 migration；`import_catalog.rs` 解析 v3 並寫入多語。
- 文檔：`CATALOG_LOCALE_SCHEMA.md`、`CATALOG_DB_SCHEMA.md`、`SPRINTS.md`。

**驗證**：`npm.cmd run check:encoding` OK；`cargo check` OK；`requireAllLocaleValues` 缺 locale 拋錯 smoke test OK。
