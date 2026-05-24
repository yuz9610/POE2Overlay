# I030-03 Existing data migration

> **文檔目的**：本文件定義 Sprint 7 中 I030-03 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不重新定義多語 schema；schema 以 I030-02 / I030-07 的決策為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-03 現有資料 migration |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I030-02 |

## 需求

將現有資料 migration 到 I030-02 / I030-07 定義的新多語 schema，保持現有 Overlay / BD Manager / Catalog Dev 能讀取，並提供可驗證的 migration / fallback 策略。

## Scope

- migration 現有 `areas.json` 到多語 schema。
- migration 或調整 catalog loader / catalog import 需要的資料結構。
- migration 現有 build JSON 中受 I030-07 影響的顯示欄位。
- 提供 deterministic migration script 或同等可重跑流程。
- 更新測試或檢查腳本，避免舊 schema 無聲回流。

Non-goals：

- 不新增新資料內容或翻譯量產。
- 不做 poe2db 抓取。
- 不做 Catalog Dev DB 編輯 UI。
- 不包含 passive schema migration。

## 驗證方式

- migration 後 `npm.cmd run check:encoding`。
- 視改動範圍執行 `npm.cmd run build`、`cargo clippy -- -D warnings` 或資料 schema 檢查。
- 抽樣確認既有 area hint / townHint / rewards 與 build 顯示欄位在 fallback locale 下仍可讀。

## 成功標準

- 現有資料遷到新 schema 後不丟失資訊。
- Runtime loader 可以讀取 migrated data。
- 後續 I030-04 不需要再做資料格式重遷移。

## 需要同步哪些文檔

- `docs/AREAS_JSON.md`
- `docs/BUILD_JSON.md`
- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`

## Dependencies

- I030-02 多語資料 schema。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
