# I032-01 AI build prompt pack

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-01 AI build prompt pack |
| Parent item | I032 AI build 入庫工作流 |
| Sprint | Sprint 5 |
| Status | Planned |
| Dependencies | 無 |

## 需求

維護者應能把 **本 repo 提供的 AI prompt** 與 **任意攻略來源**（文件、表格、網頁全文等）交給**任意外部 AI 工具**，產出符合約定格式的 **draft build JSON**，供放入 `data/build/.drafts/` 後在 BD Manager 檢視與編輯（I032-02／03）。

## Scope

- 提供可複製的 **prompt 模板**（含輸出格式、必填欄位、常見錯誤提醒）。
- 說明應一併附加的 repo 參考檔（範例 build、skills JSON、BUILD_JSON 等）；對齊 [BUILD_JSON.md](../../BUILD_JSON.md) schema v2。
- 明確 workflow：**AI 產出 → 人工校對 → 存 `.drafts/` → BD Manager 編輯 → 發布**（發布由 I032-03 實作；prompt 中註明勿直接寫 `data/build/`）。
- 更新 [CREATE_BUILD.md](../../CREATE_BUILD.md)（與必要時 BUILD_JSON 交叉引用）；不內嵌 LLM API。

Non-goals：

- 不實作 BD Manager UI（I032-02／03）。
- 不從 URL 自動抓取攻略。
- 不擴展 `passives[]` 內容支援。

## 驗證方式

- 依 prompt 說明，用至少一個外部 AI 工具 + 一份攻略摘要，產出可通過 `npm run check:build-schema` 的 draft JSON（可手動放入 `.drafts/` 驗證，完整 UI 路徑在 I032-02／03）。
- `npm.cmd run check:encoding`。

## 成功標準

- 任意 AI + 攻略來源可穩定產出符合 schema 的 draft JSON；文件為單一操作入口（CREATE_BUILD 或連結的 prompt 檔）。

## 需要同步哪些文檔

- `docs/CREATE_BUILD.md`（主更新）。
- 必要時 `docs/BUILD_JSON.md`（若 prompt 引用欄位需補充說明）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。

## Open questions

- Prompt 存放位置：嵌入 CREATE_BUILD 一節 vs 獨立 `docs/prompts/` 檔（Step 4 定案，以可維護、易複製為準）。

## 決策記錄

（Step 4／5 填寫）

## 成果

（Step 4／5 填寫）
