# Build draft JSON（draft-1）

> **文檔目的**：定義 AI 或人工產出的 **build draft** JSON（`schemaVersion: "draft-1"`）結構與校驗規則。  
> **不負責**：published build（v2／v3）schema 見 [BUILD_JSON.md](./BUILD_JSON.md)；prompt 與操作步驟見 [CREATE_BUILD.md](./CREATE_BUILD.md)。

Draft 是 **鬆散初稿**：技能／裝備名可為簡中、繁中、英文或混用，不要求 catalog 命中。  
Published build 另存於 `data/build/`（`schemaVersion: "1.0"`），由 BD Manager 依 catalog 轉換、人工修正後發布（I032-04）。

---

## 檔案位置

| 類型 | 路徑 | `schemaVersion` |
|------|------|-----------------|
| Draft | `data/build/.drafts/<id>.json` | `"draft-1"` |
| Published | `data/build/<id>.json` | `"1.0"` |

Draft JSON **不得** 直接寫入 `data/build/`。使用者經 **PoE2 BD Manager → Import** 選取外部 JSON 入庫，再於 Draft 詳情頁轉成 Build JSON 1.0 candidate（見 [CREATE_BUILD.md](./CREATE_BUILD.md)）。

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
  "stages": []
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

區域額外提示（`extraHints`）**不屬於 draft-1**；請在轉成 1.0 candidate 後於 BD Manager 編輯 published 欄位（見 [BUILD_JSON.md](./BUILD_JSON.md)）。

---

## `stages[]`

| 欄位 | 必填 | 說明 |
|------|------|------|
| `id` | 是 | 穩定英文 id，如 `level-1-30` |
| `label` | 是 | 階段標籤 |
| `levelRange` | 是 | `[min, max]` 閉區間 |
| `skillLinks` | 是 | 見下 |
| `mainSkills` | 是 | 字串陣列；預設應包含各 `skillLinks` 的主技能（攻略明確說不升級者除外） |
| `gear` | 是 | 見下；`gearSameAsPrevious` 時為 `[]` |
| `notes` | 是 | 玩法提示字串陣列；BD Manager 詳情頁**唯讀**顯示 |
| `passives` | 否 | 暫不支援；若出現須為 `[]`（Import 會移除該鍵） |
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
  "category": "弓",
  "bases": ["短弓"],
  "affixes": [
    { "label": "物理点伤", "upgradeTarget": true },
    { "label": "攻击速度" }
  ]
}
```

- 使用 `bases` 與自由文本 `affixes`；**不要** 使用 v2 的 `basePool`、`modFamily`、`group`
- `affixes[]` 僅支援 `label` 與選填 `upgradeTarget`（勿寫 `note`、`source`）

#### Gear 選填欄位

| 欄位 | 型別 | 說明 | AI 寫入指引 |
|------|------|------|-------------|
| `gear[].category` | `string?` | 物品大類原文標記（如 `"弓"`、`"法杖"`、`"Wands"`、`"身甲"`）；與 `label` 可相同。Conversion 用來輔助推導 `categorySlug` | AI 填攻略裡對這件裝備最精確的物品類型名稱；填錯或用不同語言都沒關係，conversion 做模糊匹配；攻略未說明時可不填 |
| `affixes[].upgradeTarget` | `boolean?` | 是否為升級依據詞綴（「找到帶這條詞綴就換」）；最多標一條 | AI 從攻略「此詞綴優先 / 核心詞綴」語意判斷；最多一條；其他不填 |

舊版 draft 若仍含 `affixes[].note`／`affixes[].source` 或頂層 `extraHints`，Import 會忽略或剝離；新產出的 draft 不應再包含這些鍵。

---

## 入庫與校驗

| `schemaVersion` | Import 行為（BD Manager，I032-02） |
|-----------------|-------------------------------------|
| `"draft-1"` | **結構校驗**；通過 → `.drafts/<id>.json`，列表 **Draft**；Draft detail 可轉成 1.0 candidate |
| `"1.0"` | 合法 JSON → `data/build/<id>.json`，列表 **Published** |

| 對象 | 方式 |
|------|------|
| **使用者** | BD Manager **Import** 選檔；draft-1 失敗時阻擋並顯示錯誤 |
| **開發／CI** | `npm.cmd run check:build-draft-schema`（draft-1；規則與 Import 對齊） |

draft-1 Import 只檢查結構與必填鍵，不查 catalog。轉換成 1.0 時會讀 `data/catalog.db` 匹配 gems / item bases / modifier families / areas；發布時 Rust gate 要求所有 refs 都是 catalog 中存在的 valid ref。

## Draft → 1.0 轉換

BD Manager Draft detail 的 **轉成 1.0** 會執行：

1. 讀取 `.drafts/<id>.json` 並驗證 `draft-1` 結構。
2. 將 `skillLinks[].text` 拆成寶石文字，依 catalog gems 轉成 `gemRefs`。
3. 將 `mainSkills[]` 轉成 `mainSkillRefs`；若未提供，會用每條 skill link 的第一顆寶石作為候選主技能。
4. 將 `gear[].bases[]` 轉成 `baseRefs`，並嘗試由 item base category 推導 slot；若 base 路徑失敗，以 `gear[].category` 欄位做 category hint 輔助推導 `categorySlug`（`categorySlugSource: "categoryHint"`）。
5. 將 `gear[].affixes[]` 轉成 `{ modFamily, generationType, sourceType?, template? }`：以 **templatized `mod_text`（template）** 對照 catalog（與 BD Manager 詞綴 picker 同一套 `templatize_mod_text`）；低信心匹配在 candidate 上標 `templateMatchPending` + `draftSourceLabel`（僅編輯期，**不寫入** published 1.0）。**Mobalytics 縮寫**（`Evasion`、`Resistances`/`Resists`/`Resist`/`Resistance`、`Adds # to # Elemental Damage` 等）轉為 `pseudoAffix` + `draftSourceLabel`，BD Manager 以 **`[PSEUDO]`** chip 顯示，且可在一般編輯流程中選擇、匹配並保存到 1.0 JSON。`Flat damage` / `Flat dmg` 會展開為兩條 candidate affix：`[PSEUDO] Elemental Damage` + `[Normal Prefix] Adds # to # Physical Damage`（後者低信心時仍標記待確認）。`Life` 不走 pseudo，改以 catalog 匹配並**降權生命再生**、優先 +# 最大生命。匹配用草稿 `language`，寫入 candidate 的 `template` 會對齊 **BD Manager UI locale**（`areas_loader_locale`）。同 `modFamily` 多模板（如弓上「攻擊技能等級 / 投射物技能等級」）依草稿原文與語意 token（如 `projectile` / `投射物`）消歧。舊版 draft 的 `affixes[].source` 仍可在轉換時正規化為 `sourceType`（向後相容）。
6. 若 `affixes[].upgradeTarget: true` 且對應詞綴匹配成功，回傳 `candidateUpgradeByAffix`（編輯期提示；發布前須確認或忽略）。
7. 1.0 `extraHints` 預設為 `[]`；使用者可在 candidate 編輯表單手動新增區域提示。

匹配結果分為：

| 狀態 | 意義 |
|------|------|
| `matched` | 明確命中 catalog ref |
| `lowConfidence` | 命中 catalog ref，但只靠 normalized / typo-tolerant 比對；發布前應人工檢查 |
| `unmatched` | 找不到 catalog ref；candidate 會保留空 ref 或省略內容，發布會被阻止 |

無法匹配的原文會留在 conversion diagnostics；不會寫入假 ref。使用者需在 1.0 candidate 編輯表單中用 catalog picker 修正後再發布。

---

## 版本對照

| 版本 | 用途 | skillLinks | gear 底材 |
|------|------|------------|-----------|
| draft-1 | AI 初稿 | `{ "text" }` 自由文本 | `bases[]` 自由文本 |
| 1.0（published） | Overlay 執行 | `gemRefs[]` catalog slug | `baseRefs[]` catalog `item_slug` |

---

## 相關文件

| 文件 | 內容 |
|------|------|
| [CREATE_BUILD.md](./CREATE_BUILD.md) | 三語 prompt、BD Manager Import 流程 |
| [BUILD_JSON.md](./BUILD_JSON.md) | Published v2 schema |
| [prompts/build-from-guide.zh-CN.md](./prompts/build-from-guide.zh-CN.md) | 簡中 prompt |
| [prompts/build-from-guide.zh-TW.md](./prompts/build-from-guide.zh-TW.md) | 繁中 prompt |
| [prompts/build-from-guide.en.md](./prompts/build-from-guide.en.md) | 英文 prompt |
