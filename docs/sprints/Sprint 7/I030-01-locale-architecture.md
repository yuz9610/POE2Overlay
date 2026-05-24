# I030-01 Locale architecture

> **文檔目的**：本文件定義 Sprint 7 中 I030-01 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不承載最終 locale schema 細節；schema 決策以 I030-02 / I030-07 與對應 SOT 文檔為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-01 全鏈路 locale 架構 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Done |
| Dependencies | 無 |

## 需求

定義 PoE2 Overlay 全鏈路多語言架構：locale source、fallback、Client.txt area identity、資料讀寫責任、Overlay / BD Manager / Catalog Dev 的讀取契約，以及 build / area / catalog 顯示資料的 ownership。

## Scope

- 定義 runtime locale 來源與優先順序：使用者設定、資料 source locale、fallback locale；I030 v1 暫不自動採用 OS locale。
- 定義 `Client.txt` area name identity：遊戲 log 原文名稱可能是 `zh-CN` / `zh-TW` / `en`，必須透過 aliases 對應到 stable catalog area id，不被 UI locale 破壞。
- 定義三 app 責任：
  - Overlay：正常模式只讀並按 runtime locale 顯示；dev mode area card edit 可寫 area catalog 資料。
  - BD Manager：讀寫 build JSON；build 中來自 catalog 的資料透過 catalog reference 顯示多語。
  - Catalog Dev：讀寫 catalog / areas 多語資料。
- 定義 fallback 策略：缺翻譯時顯示 source locale 或 fallback locale，並保留可診斷狀態。
- 定義 I030-02 / I030-04 / I030-07 / I030-08 的接口邊界。

Non-goals：

- 不實作 migration。
- 不改 UI 顯示邏輯。
- 不定 passive schema。
- 不做 poe2db 抓取。
- 不引入 UI i18n framework；UI chrome i18n 留 I030-08。

## 驗證方式

- 架構文檔能回答：locale 從哪裡來、area identity 如何保持穩定、fallback 如何決策、三 app 讀寫責任如何切分。
- `docs/ARCHITECTURE.md` 與必要 schema SOT 有連結或摘要同步。
- `npm.cmd run check:encoding`。

## 成功標準

- I030-02 / I030-04 / I030-07 / I030-08 可以按本 task 的架構決策執行，不再需要重新定義 locale ownership。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`
- 必要時新增或更新 locale / catalog schema SOT 文檔

## Dependencies

- 無。

## 決策記錄

### Step 4 execution plan（2026-05-24）

- 新增 `docs/LOCALE_ARCHITECTURE.md` 作為多語言架構 SOT。
- `docs/ARCHITECTURE.md` 只放摘要與連結，避免複製長篇 schema 細節。
- 更新 `docs/README.md` 文檔索引，加入 locale 架構 ownership。
- 修正 Sprint 7 task 切分：
  - I030-02 負責 areas / skills / bases / modifiers 等 catalog 多語 schema。
  - I030-04 負責 migration + 三 app 多語讀取與顯示。
  - I030-07 負責 Build JSON catalog-reference schema。
  - I030-08 保留 UI chrome i18n 後續 task。
- 不改 runtime code、不 migration data、不新增 UI i18n framework。

### Architecture decisions

- Domain data localization 使用 shared locale resolver；未來 UI chrome i18n 另由 I030-08 處理。兩者共享 locale context，但 catalog/build domain data 不放進 UI i18n resource files。
- I030 v1 支援 locale：`zh-TW`、`zh-CN`、`en`。
- Runtime display locale 優先使用未來 `settings.locale`；未設定時 app default 為 `zh-TW`；I030 v1 暫不採用 OS locale 自動判定。
- `Client.txt` area name 是 lookup alias，不是 display name；areas catalog 必須支援 `zh-CN` / `zh-TW` / `en` aliases 對應到 stable area id。
- Overlay 正常模式只讀；dev mode area card edit 是明確例外，可寫 area catalog 資料。
- Build JSON 只有來自 catalog 的資料做多語顯示；自由文字欄位不在 I030 v1 做多語欄位。
- Catalog domain schema 不只 areas，也包含 skills、item bases、modifiers 等 domain catalog。

## 成果

### Step 4 implementation result（2026-05-24）

- 新增 [LOCALE_ARCHITECTURE.md](../../LOCALE_ARCHITECTURE.md) 作為多語言架構 SOT。
- 定義 domain data localization 與 UI chrome i18n 分層：
  - catalog / build domain data 使用 shared locale resolver。
  - UI 固定文案 i18n 留給 I030-08；未來可評估 `i18next` / `react-i18next`。
- 定義 `Client.txt` area lookup：
  - `Client.txt` 可能輸出 `zh-CN` / `zh-TW` / `en`。
  - area lookup 以 multi-locale aliases 對應 stable area id。
  - display name 不作為唯一 lookup key。
- 定義三 app responsibility：
  - Overlay 正常模式只讀；dev mode area card edit 是 area catalog 寫入例外。
  - BD Manager 讀寫 build JSON；build 中來自 catalog 的資料透過 catalog reference 顯示多語。
  - Catalog Dev 是 catalog / areas 多語資料維護入口。
- 修正 Sprint 7 task 切分：
  - I030-02：Catalog 多語 schema，包含 areas / skills / bases / modifiers。
  - I030-04：Migration + 三 app 多語讀取與顯示。
  - I030-07：Build JSON catalog-reference schema。
  - I030-08：UI chrome i18n follow-up。
  - 移除獨立 I030-03 task。
- 同步 `docs/ARCHITECTURE.md` locale 架構摘要與 `docs/README.md` 文檔索引。

### Step 4 verification（2026-05-24）

| 項目 | 結果 |
|------|------|
| `npm.cmd run check:encoding` | Pass |
| Scope check | Pass；未改 runtime code、未 migration data、未引入 UI i18n framework |

### Step 5 acceptance（2026-05-24）

- **Accept**：`LOCALE_ARCHITECTURE.md` 已定義 domain data localization / UI chrome i18n 分層、Client.txt 多語 aliases、fallback、三 app responsibility 與後續 task handoff。
- Sprint 7 task 切分已同步為 I030-02 + I030-04 + I030-07，無獨立 I030-03。
- 驗收確認：未改 runtime code、未 migration data、未引入 UI i18n framework；`npm.cmd run check:encoding` Pass。
