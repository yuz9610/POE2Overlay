# I030-04 Migration and app locale display

> **文檔目的**：本文件定義 Sprint 7 中 I030-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責新增翻譯內容；本 task 只讓 app 正確讀取與顯示 migrated 多語資料。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-04 Migration + 三 app 多語讀取與顯示 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I030-02, I030-07 |

## 需求

將現有 areas / catalog / build 相關資料 migration 到 I030-02 / I030-07 定義的新 schema，並讓 Overlay、BD Manager、Catalog Dev 使用新 schema 讀取與顯示現有資料，包含 fallback 與必要的 diagnostic 狀態。

Catalog 新版資料構造流程採用 **抓取 → 清理 → 生成候選 `catalog.db` → DB 對比 → 編輯 → 發布**。本 task 的 migration 應以 `data/stage/` 內的候選 DB 與 cleaned artifacts 為輸入／驗證來源；生成步不得直接 replace runtime `data/catalog.db`，發布才 replace 並自動備份。

## Scope

- Migration 現有 `areas.json` 與 catalog import / loader 所需資料結構。
- Migration 現有 build JSON 中受 I030-07 影響的 catalog references。
- 提供 deterministic migration script 或同等可重跑流程。
- 對齊 `data/stage/`：清理產物只作診斷，不作 gate；對比只比較候選 DB 與 runtime DB；候選 DB 可經 Catalog Dev 編輯後再發布。
- Overlay：area hint / townHint / rewards / build 顯示欄位按 runtime locale 顯示。
- BD Manager：build 列表 / 詳情使用新 build JSON schema 讀取與顯示。
- Catalog Dev：areas catalog 列表 / detail 使用新多語 schema 顯示，保留 identity / order。**→ 已拆至 I027-03**（Catalog Dev 全 domain 瀏覽；breaking）。
- 將 shared TS / Rust types 更新為新 contract。
- 對缺失 locale 的 fallback 做可理解顯示與 log / debug 診斷。

Non-goals：

- 不做完整 UI i18n 文案翻譯。
- 不做 Catalog Dev DB 編輯。
- 不重做 poe2db 抓取／清理 pipeline；只消費新版 `data/stage/` 契約並同步 migration 讀取。
- 不新增 I030-06 task；原 Build 顯示多語 polish 以 I030-05 Deferred 保留。
- 不新增新翻譯內容或量產資料。

## 驗證方式

- `npm.cmd run build`。
- Rust 變更執行 `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- 手動或 smoke 驗證 Overlay / BD Manager / Catalog Dev 能讀取 migrated data，缺翻譯時 fallback 正常。
- 驗證 migration 使用候選 DB / staged artifacts 時，不會在發布前覆寫 `data/catalog.db`；發布流程需有 backup report。
- 抽樣確認 Client.txt `zh-CN` / `zh-TW` / `en` aliases 能對應到 stable area id（可用測試資料或 fixture）。

## 成功標準

- 三個 app 都能讀新 schema，不依賴舊單語欄位。
- 現有資料在 fallback locale 下可正常顯示。
- Migration 後不丟失既有 hint / townHint / rewards / build catalog reference 資訊。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/USER_GUIDE.md`（如玩家可見設定或顯示行為改變）
- `docs/SPRINTS.md`

## Dependencies

- I030-02 Catalog 多語 schema。
- I030-07 Build JSON 多語 schema。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
