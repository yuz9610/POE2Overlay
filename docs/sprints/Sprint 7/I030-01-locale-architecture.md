# I030-01 Locale architecture

> **文檔目的**：本文件定義 Sprint 7 中 I030-01 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不承載最終 locale schema 細節；schema 決策以 I030-02 / I030-07 與對應 SOT 文檔為準。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-01 全鏈路 locale 架構 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | 無 |

## 需求

定義 PoE2 Overlay 全鏈路多語言架構：locale source、fallback、Client.txt area identity、資料讀寫責任、Overlay / BD Manager / Catalog Dev 的讀取契約，以及 build / area / catalog 顯示資料的 ownership。

## Scope

- 定義 runtime locale 來源與優先順序：使用者設定、系統語言、資料 source locale、fallback locale。
- 定義 `Client.txt` area name identity：遊戲 log 原文名稱如何對應 catalog record，不被 UI locale 破壞。
- 定義三 app 責任：
  - Overlay：只讀並按 runtime locale 顯示。
  - BD Manager：讀寫 build JSON 的多語資料。
  - Catalog Dev：讀寫 catalog / areas 多語資料。
- 定義 fallback 策略：缺翻譯時顯示 source locale 或 fallback locale，並保留可診斷狀態。
- 定義 I030-02 / I030-03 / I030-04 / I030-07 的接口邊界。

Non-goals：

- 不實作 migration。
- 不改 UI 顯示邏輯。
- 不定 passive schema。
- 不做 poe2db 抓取。

## 驗證方式

- 架構文檔能回答：locale 從哪裡來、area identity 如何保持穩定、fallback 如何決策、三 app 讀寫責任如何切分。
- `docs/ARCHITECTURE.md` 與必要 schema SOT 有連結或摘要同步。
- `npm.cmd run check:encoding`。

## 成功標準

- I030-02 / I030-03 / I030-04 / I030-07 可以按本 task 的架構決策執行，不再需要重新定義 locale ownership。

## 需要同步哪些文檔

- `docs/ARCHITECTURE.md`
- `docs/SPRINTS.md`
- 必要時新增或更新 locale / catalog schema SOT 文檔

## Dependencies

- 無。

## 決策記錄

待 Step 4 execution plan 回填。

## 成果

待 Step 4 / Step 5 回填。
