# 用 AI 自建 Build JSON

> **文檔目的**：說明如何用外部 AI 從 BD 攻略產出 **draft** JSON，並經 BD Manager **Import** 入庫。  
> **不負責**：draft schema 見 [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md)；published schema 見 [BUILD_JSON.md](./BUILD_JSON.md)。

---

## 流程

1. 依攻略語言選 prompt（整段複製）：

   | 攻略語言 | Prompt |
   |----------|--------|
   | 简体中文 | [build-from-guide.zh-CN.md](./prompts/build-from-guide.zh-CN.md) |
   | 繁體中文 | [build-from-guide.zh-TW.md](./prompts/build-from-guide.zh-TW.md) |
   | English | [build-from-guide.en.md](./prompts/build-from-guide.en.md) |

2. 將末尾占位符換成攻略全文，貼到外部 AI（ChatGPT、Claude 等）。

3. 將 AI 輸出的 JSON 存成任意位置的 `.json` 檔（例如桌面或下載資料夾）。

4. 開啟 **PoE2 BD Manager** → 點 **Import** → 選取該 JSON。

5. BD Manager 會辨識 `schemaVersion`、檢查是否合法；通過後以 **Draft** 存入並可編輯。不通過則顯示錯誤，不寫入。

發布至 Overlay 可用的 published build 待 I032-03／schema v3。

---

## Draft 與 Published

| | Draft | Published 1.0 |
|--|-------|---------------|
| 入庫方式 | BD Manager **Import**（draft-1） | BD Manager 編輯後 **Save**（或直接放入 `data/build/`） |
| `schemaVersion` | `"draft-1"` | `"1.0"` |
| 技能／裝備名 | 自由文本，語言隨攻略 | catalog slug（`gemRefs`、`baseRefs`、`areaRef`、`mainSkillRefs`） |
| Overlay 可選 | 否 | 是 |

**schema 1.0** 是 published build 的唯一支援版本（catalog 強綁定 + locale refs）。Legacy `schemaVersion: 2` 自 I030-09 起 runtime **不再讀取**；任何舊 v2 檔需先離線 migrate（見 [BUILD_JSON.md § Migration contract](./BUILD_JSON.md#migration-contract)）。schema 詳見 [BUILD_JSON.md § Build JSON 1.0 Schema](./BUILD_JSON.md#build-json-10-schema)。

---

## 手動補 `extraHints`

Draft 階段 AI 一律輸出 `"extraHints": []`。若要地圖提醒，在 BD Manager 編輯 draft 或發布後對照 `data/areas.json` 填寫（見 [BUILD_JSON.md § extraHints](./BUILD_JSON.md)）。
