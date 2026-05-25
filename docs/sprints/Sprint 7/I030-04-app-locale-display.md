# I030-04 App locale display

> **文檔目的**：本文件定義 Sprint 7 中 I030-04 的 task scope、驗收方式與文檔同步要求。
> **不負責**：不負責新增翻譯內容；不負責 Catalog Dev pipeline 流程優化，該 scope 見 I027-04。

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I030-04 三 app 多語讀取與顯示 |
| Parent item | I030 全鏈路多語言 |
| Sprint | Sprint 7 |
| Status | Planned |
| Dependencies | I030-02, I030-07 |

## 需求

讓 Overlay、BD Manager、Catalog Dev 使用 I030-02 / I030-07 定義的新 schema 讀取與顯示現有資料，包含 runtime locale、fallback 與必要的 diagnostic 狀態。

## Scope

- Overlay / BD Manager / Catalog Dev 共用 locale resolver 與 fallback 語意，對齊 Rust / TS contract。
- Overlay：area hint / townHint / rewards / build 顯示欄位按 runtime locale 顯示。
- BD Manager：build 列表 / 詳情使用新 build JSON schema 讀取與顯示。
- Catalog Dev：areas / skills / item-bases / modifiers 列表與 detail 使用新多語 schema 顯示，保留 identity / order。
- 支援現有資料轉換後的讀取 contract；必要時提供最小 deterministic migration / fixture 更新，但 pipeline 流程優化不在本 task。
- 將 shared TS / Rust types 更新為新 contract。
- 對缺失 locale 的 fallback 做可理解顯示與 log / debug 診斷。

Non-goals：

- 不做完整 UI i18n 文案翻譯。
- 不做 Catalog Dev DB 編輯。
- 不重做 poe2db 抓取／清理／生成／對比／發布 pipeline；該流程優化由 I027-04 負責。
- 不新增 I030-06 task；原 Build 顯示多語 polish 以 I030-05 Deferred 保留。
- 不新增新翻譯內容或量產資料。

## 驗證方式

- `npm.cmd run build`。
- Rust 變更執行 `cargo clippy -- -D warnings`。
- `npm.cmd run check:encoding`。
- 手動或 smoke 驗證 Overlay / BD Manager / Catalog Dev 能讀取新 schema data，缺翻譯時 fallback 正常。
- 抽樣確認 Client.txt `zh-CN` / `zh-TW` / `en` aliases 能對應到 stable area id（可用測試資料或 fixture）。

## 成功標準

- 三個 app 都能讀新 schema，不依賴舊單語欄位。
- 現有資料在 fallback locale 下可正常顯示。
- 新 schema 讀取不丟失既有 hint / townHint / rewards / build catalog reference 資訊。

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
