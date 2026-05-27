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

6. 在 Draft 詳情頁點 **轉成 1.0**。BD Manager 會讀 `data/catalog.db`，將自由文字技能、底材、詞綴與區域轉成 Build JSON 1.0 refs。

7. 檢查轉換結果（Draft 詳情頁開啟草稿後會自動 **轉成 1.0** 並進入 candidate 編輯器）：
   - 頂部 **Issue Summary** 可折疊面板：按 domain（技能、底材、詞綴、區域…）顯示剩餘問題數；展開後每列有 **前往修正**，會捲動到對應欄位。
   - `matched`：已明確命中 catalog。
   - `lowConfidence`：有候選 ref，但可能是錯字或模糊匹配；詞綴可能出現 **待確認** chip 與「確認模板匹配」按鈕（例如 Mobalytics 簡寫 `+# Projectile Skills`）。
   - `unmatched`：找不到 ref，必須在 1.0 candidate 表單中手動選擇或修正。
   - 表單內有問題的 gem chip、底材、詞綴 chip、區域名稱旁會顯示 ⚠ / ✗；修正後標記會消失。

8. 若 AI 草稿標記了 **升級依據詞綴**（`upgradeTarget`），轉換成功後裝備卡會提示 **確認 / 忽略** 是否設為 `upgradeByAffix`。

9. 一切 refs 都有效後，點 **發布 1.0**。成功後會寫入 `data/build/<id>.json`，Overlay 才能選用。

---

## Draft 與 Published

| | Draft | Published 1.0 |
|--|-------|---------------|
| 入庫方式 | BD Manager **Import**（draft-1） | Draft detail **轉成 1.0** 後 **發布 1.0**（或直接放入 `data/build/`） |
| `schemaVersion` | `"draft-1"` | `"1.0"` |
| 技能／裝備名 | 自由文本，語言隨攻略；`gear[].category`、`affixes[].source`、`affixes[].upgradeTarget` 為可選提示（`promptVersion` 仍 `"1"`） | catalog slug（`gemRefs`、`baseRefs`、`areaRef`、`mainSkillRefs`）；詞綴以 **template**（templatized `mod_text`）+ `modFamily` 辨識；特殊裝備升級可在 BD Manager 將某條詞綴設為 `upgradeByAffix` |
| Overlay 可選 | 否 | 是 |

**schema 1.0** 是 published build 的唯一支援版本（catalog 強綁定 + locale refs）。Legacy `schemaVersion: 2` 自 I030-09 起 runtime **不再讀取**；任何舊 v2 檔需先離線 migrate（見 [BUILD_JSON.md § Migration contract](./BUILD_JSON.md#migration-contract)）。schema 詳見 [BUILD_JSON.md § Build JSON 1.0 Schema](./BUILD_JSON.md#build-json-10-schema)。

---

## 手動補 `extraHints`

Draft 階段 AI 一律輸出 `"extraHints": []`。若要地圖提醒，可在轉成 1.0 candidate 後於 BD Manager 的 `extraHints` 表單選 catalog area 並填 hint（見 [BUILD_JSON.md § extraHints](./BUILD_JSON.md)）。
