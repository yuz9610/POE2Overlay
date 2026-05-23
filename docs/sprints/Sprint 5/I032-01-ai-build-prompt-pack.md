# I032-01 AI build prompt pack

## Metadata

| 欄位 | 內容 |
|------|------|
| Task | I032-01 AI build prompt pack |
| Parent item | I032 AI build 入庫工作流 |
| Sprint | Sprint 5 |
| Status | Done |
| Dependencies | 無 |

## 需求

維護者應能把 **本 repo 提供的 AI prompt** 與 **任意攻略來源**（文件、表格、網頁全文等）交給**任意外部 AI 工具**，產出符合約定格式的 **draft build JSON**，供放入 `data/build/.drafts/` 後在 BD Manager 檢視與編輯（I032-02／03）。

## Scope

- 提供可複製的 **三語 prompt**（简中／繁中／英文）與 **draft-1** schema；鬆散初稿存 `.drafts/`。
- 更新 [CREATE_BUILD.md](../../CREATE_BUILD.md)、[BUILD_JSON_DRAFT.md](../../BUILD_JSON_DRAFT.md)；不內嵌 LLM API。

Non-goals：

- 不實作 BD Manager UI（I032-02／03）。
- 不從 URL 自動抓取攻略。
- 不擴展 `passives[]` 內容支援。

## 驗證方式

- 依 prompt 用外部 AI 產出 JSON → 存成任意 `.json` → **BD Manager Import** 通過（I032-02；此前可先用 `npm run check:build-draft-schema` 作開發參考）。
- `npm.cmd run check:encoding`。

## 成功標準

- 任意 AI + 攻略可產出 draft-1 JSON；使用者依 [CREATE_BUILD.md](../../CREATE_BUILD.md) 經 BD Manager Import 入庫（Import 實作為 I032-02）。

## 需要同步哪些文檔

- `docs/CREATE_BUILD.md`（主更新）。
- 必要時 `docs/BUILD_JSON.md`（若 prompt 引用欄位需補充說明）。
- `docs/SPRINTS.md` 與本 task doc。

## Dependencies

- 無。

## Open questions

- ~~Prompt 存放位置~~ → `docs/prompts/build-from-guide.{zh-CN,zh-TW,en}.md`
- ~~Draft vs published schema~~ → draft-1 鬆散；published v2 現行、v3 規劃

## 決策記錄

- **2026-05-22 Step 4**：Sprint 5 選 **A** — 只交付 draft 管道；I032-03 發布 **Deferred**（待 schema v3 + I030）。
- **draft-1**：`schemaVersion: "draft-1"`；技能／裝備自由文本；頂層 `language` = 攻略原文語言（`zh-CN`／`zh-TW`／`en`／`mixed`）。
- **Prompt**：三語自包含（简中／繁中／英文），不含 repo 路徑。
- **使用者入庫**：BD Manager **Import**（I032-02）；`npm run check:build-draft-schema` 僅供開發／CI。
- **2026-05-23 Accept**：與 I032-02 一併驗收；`check:build-draft-schema` 通過 5 draft 檔。

## 成果

- `docs/BUILD_JSON_DRAFT.md` — draft-1 schema SOT
- `docs/prompts/build-from-guide.zh-CN.md`、`zh-TW.md`、`en.md`
- `docs/CREATE_BUILD.md` — 簡化流程（選 prompt → 貼攻略 → 存 JSON → BD Manager Import）
- `scripts/check_build_draft_schema.mjs`、`npm run check:build-draft-schema`
- `data/build/.drafts/.gitkeep`、`.gitignore` 忽略 `*.json`
- `docs/BUILD_JSON.md` § Schema 版本、`docs/README.md` 索引
- `docs/SPRINTS.md`：I032-01 Done、I032-02 Done、I032-03 Deferred
