# Build draft JSON（draft-1）

> **文檔目的**：定義 AI 或人工產出的 **build draft** JSON（`schemaVersion: "draft-1"`）結構與校驗規則。  
> **不負責**：published build（v2／v3）schema 見 [BUILD_JSON.md](./BUILD_JSON.md)；prompt 與操作步驟見 [CREATE_BUILD.md](./CREATE_BUILD.md)。

Draft 是 **鬆散初稿**：技能／裝備名可為簡中、繁中、英文或混用，不要求 catalog 命中。  
Published build 另存於 `data/build/`（`schemaVersion` 為 `2` 或規劃中的 `3`），由 BD Manager 後續編輯與發布（I032-02／03）。

---

## 檔案位置

| 類型 | 路徑 | `schemaVersion` |
|------|------|-----------------|
| Draft | `data/build/.drafts/<id>.json` | `"draft-1"` |
| Published（現行） | `data/build/<id>.json` | `2` |
| Published（規劃） | `data/build/<id>.json` | `3`（catalog 強綁定，待 I030） |

Draft JSON **不得** 直接寫入 `data/build/`。使用者經 **PoE2 BD Manager → Import** 選取外部 JSON 入庫（見 [CREATE_BUILD.md](./CREATE_BUILD.md)）。

---

## 頂層結構

```json
{
  "schemaVersion": "draft-1",
  "id": "lightning-rod-ranger-leveling",
  "name": "闪电杆 游侠 开荒",
  "gameVersion": "0.4 TLotD",
  "language": "zh-CN",
  "source": {
    "site": "Mobalytics",
    "author": "",
    "url": "",
    "updatedAt": ""
  },
  "character": {
    "classes": ["游侠"],
    "ascendancies": []
  },
  "tags": ["开荒"],
  "overview": "一两句摘要。",
  "draft": {
    "createdAt": "2026-05-22",
    "promptVersion": "1",
    "status": "raw",
    "notes": ""
  },
  "stages": [],
  "extraHints": []
}
```

### 元資料

| 欄位 | 必填 | 說明 |
|------|------|------|
| `schemaVersion` | 是 | 固定 `"draft-1"` |
| `id` | 是 | 英文 kebab-case；建議與檔名一致 |
| `name` | 是 | BD 名稱；語言隨攻略 |
| `gameVersion` | 是 | 如 `0.4 TLotD`；未知可 `""` |
| `language` | 是 | **攻略原文語言**：`zh-CN`／`zh-TW`／`en`／`mixed` |
| `source` | 是 | `site`、`author`、`url`、`updatedAt`（可空字串） |
| `character.classes` | 是 | 字串陣列 |
| `character.ascendancies` | 是 | 升級 BD 可 `[]` |
| `tags` | 是 | 字串陣列，可 `[]` |
| `overview` | 是 | 摘要；語言隨攻略 |
| `draft.createdAt` | 是 | `YYYY-MM-DD` |
| `draft.promptVersion` | 是 | 對應 repo prompt 版本（目前 `"1"`） |
| `draft.status` | 是 | 如 `raw` |
| `draft.notes` | 是 | 可 `""` |
| `extraHints` | 是 | AI 一律 `[]` |

---

## `stages[]`

| 欄位 | 必填 | 說明 |
|------|------|------|
| `id` | 是 | 穩定英文 id，如 `level-1-30` |
| `label` | 是 | 階段標籤 |
| `levelRange` | 是 | `[min, max]` 閉區間 |
| `skillLinks` | 是 | 見下 |
| `mainSkills` | 是 | 字串陣列，可 `[]` |
| `gear` | 是 | 見下；`gearSameAsPrevious` 時為 `[]` |
| `passives` | 是 | 預設 `[]` |
| `transition` | 是 | 預設 `[]` |
| `notes` | 是 | 預設 `[]` |
| `gearSameAsPrevious` | 否 | 與 v2 語意相同 |

### `skillLinks`

每條為物件：

```json
{ "text": "闪电杆 - 元素武装", "weaponSet": "set1" }
```

- `text`：整條連結自由文本，寶石以 `" - "` 分隔
- `weaponSet`：可選 `set1`／`set2`

### `gear`

```json
{
  "id": "main-bow",
  "slot": "weapon",
  "label": "弓",
  "bases": ["短弓"],
  "affixes": [{ "label": "物理点伤", "note": "前缀" }]
}
```

- 使用 `bases` 與自由文本 `affixes`；**不要** 使用 v2 的 `basePool`、`modFamily`、`group`

---

## 入庫與校驗

| `schemaVersion` | Import 行為（BD Manager，I032-02） |
|-----------------|-------------------------------------|
| `"draft-1"` | **結構校驗**；通過 → `.drafts/<id>.json`，列表 **Draft** |
| `2`／`3` | **暫不校驗**（Sprint 5）；合法 JSON → `data/build/<id>.json`，列表 **Published** |

| 對象 | 方式 |
|------|------|
| **使用者** | BD Manager **Import** 選檔；draft-1 失敗時阻擋並顯示錯誤 |
| **開發／CI** | `npm.cmd run check:build-draft-schema`（draft-1；規則與 Import 對齊） |

draft-1 只檢查結構與必填鍵，不查 catalog。v2／v3 Import 的完整校驗待後續 sprint。

---

## 版本對照

| 版本 | 用途 | skillLinks | gear 底材 |
|------|------|------------|-----------|
| draft-1 | AI 初稿 | `{ "text" }` 自由文本 | `bases[]` 自由文本 |
| 2（現行 published） | Overlay 執行 | 英文字串／`link` | `basePool` 繁中 + catalog |
| 3（規劃） | catalog + locale | `gemSlugs[]` | catalog id |

---

## 相關文件

| 文件 | 內容 |
|------|------|
| [CREATE_BUILD.md](./CREATE_BUILD.md) | 三語 prompt、BD Manager Import 流程 |
| [BUILD_JSON.md](./BUILD_JSON.md) | Published v2 schema |
| [prompts/build-from-guide.zh-CN.md](./prompts/build-from-guide.zh-CN.md) | 簡中 prompt |
| [prompts/build-from-guide.zh-TW.md](./prompts/build-from-guide.zh-TW.md) | 繁中 prompt |
| [prompts/build-from-guide.en.md](./prompts/build-from-guide.en.md) | 英文 prompt |
