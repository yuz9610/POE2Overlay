# I030-02 Multilingual data schema

> **文檔目的**：本文件定義 Sprint 7 中 I030-02 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責 build JSON 多語 schema 的完整規格；build JSON 以 I030-07 與 `docs/BUILD_JSON.md` 為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-02 多語資料 schema |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I030-01 |

## 需求

為現有 areas / catalog 資料建立多語 schema，覆蓋 sections、maps、town special map、hints、townHint、rewards、order、source locale、fallback 與 migration 需要的欄位。

## Scope

- 定義 `areas.json` / catalog DB 的多語資料模型。
- 定義 localized text 結構、source locale、fallback locale 與缺失翻譯表示方式。
- 定義 `areas.json` 中 sections / maps / town special map 的 order 與 identity。
- 定義 rewards label / text / priority / completion identity 在多語資料中的表示方式。
- 定義 catalog loader 對 Overlay / BD Manager / Catalog Dev 回傳的 typed contract。
- 更新對應 schema SOT 文檔。

Non-goals：

- 不實作 migration；由 I030-03 完成。
- 不實作 app 顯示；由 I030-04 完成。
- 不定 build JSON schema；由 I030-07 完成。
- 不包含 passive schema。

## 驗證方式

- schema 文檔能描述現有 `areas.json` 每類欄位如何映射到多語結構。
- schema 明確保留 Client.txt area identity，不以 UI 顯示名稱作為唯一 key。
- `npm.cmd run check:encoding`。

## 成功標準

- I030-03 可以按本 schema migration 現有資料。
- I030-04 可以按本 schema 實作讀取與顯示。

## 需要同步哪些文檔

- `docs/AREAS_JSON.md`
- `docs/ARCHITECTURE.md`
- 必要時新增或更新 catalog schema SOT 文檔
- `docs/SPRINTS.md`

## Dependencies

- I030-01 全鏈路 locale 架構。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
