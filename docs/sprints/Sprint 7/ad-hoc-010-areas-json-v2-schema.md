# ad-hoc-010 areas.json v2 schema（catalog id）

> **文檔目的**：本文件定義 Sprint 7 ad-hoc-010 的 task scope 與驗收。
> **不負責**：runtime migration 與 loader 實作（I030-04）。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | ad-hoc-010 areas.json v2 schema（catalog id） |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | I030-02 |

## 需求

定義 `data/areas.json` **schemaVersion 2**：section / town / map 使用 **poe2db catalog stable id**（與 normalized `map-records` / section slug 一致），`displayName` 承載多語顯示，`clientAliases` 承載 Client.txt 額外別名；hint / rewards 維持可編輯內容欄位。

## Scope

- 更新 [AREAS_JSON.md](../../AREAS_JSON.md) v2 章節（SOT）。
- 新增機器可讀 [data/schemas/areasInfo.schema.json](../../../data/schemas/areasInfo.schema.json)（取代原 `areas.v2.schema.json`）。
- 與 [CATALOG_LOCALE_SCHEMA.md](../../CATALOG_LOCALE_SCHEMA.md) 對齊 section / map id 命名（`Act_1`、`The_Riverbank` 等）。
- v1 → v2 對照表（legacy `sections[].name` ↔ catalog section id）。

Non-goals：

- 不 migration 現有 `data/areas.json`（I030-04）。
- 不改 Overlay runtime loader。

## 驗證方式

- `npm.cmd run check:encoding`
- JSON schema 見 `areasInfo.schema.json`；示例 `areasInfo_zh-TW.json` 通過結構檢查。

## 成功標準

- 維護者可依 AREAS_JSON v2 與 JSON schema 撰寫以 catalog id 為 identity 的 areas 資料。
- section / map `id` 與 poe2db normalized slug 一致。

## 需要同步哪些文檔

- `docs/AREAS_JSON.md`
- `docs/CATALOG_LOCALE_SCHEMA.md`（交叉連結）
- `docs/SPRINTS.md`

## 決策記錄

- **Area / section id** = poe2db page slug（與 I030-02 / normalized 相同），非 legacy `ACT1` 顯示名。
- **areas.json v2 不含 `displayName` / `clientAliases`**：顯示名與 Client.txt 別名由 catalog 提供；本檔只存 id + hint/rewards。
- **Legacy v1** 仍為 runtime 現行格式；v2 輸出為 `data/areasInfo_{locale}.json`（見 `npm run migrate:areas:info`）。

## 成果

**2026-05-24**

- [AREAS_JSON.md](../../AREAS_JSON.md) 新增 **Areas catalog v2** 章節：catalog id、LocalizedText、legacy v1 對照表。
- [data/schemas/areasInfo.schema.json](../../../data/schemas/areasInfo.schema.json) JSON Schema。
- [CATALOG_LOCALE_SCHEMA.md](../../CATALOG_LOCALE_SCHEMA.md) Import 區 cross-link。
