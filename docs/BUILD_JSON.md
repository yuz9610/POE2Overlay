# Build JSON 說明

> **文檔目的**：本文件是 `data/build/*.json` schema、欄位語意、程式支援範圍與 Overlay 卡片對照的單一真相來源。  
> **不負責**：draft schema 見 [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md)；從攻略產生 draft 的流程在 [CREATE_BUILD.md](./CREATE_BUILD.md)；玩家界面說明在 [USER_GUIDE.md](./USER_GUIDE.md)。

本文件說明 `data/build/*.json` 的用途、包含哪些內容、程式實際支援到哪裡，以及與其他資料檔的關係。玩家視角的界面說明見 [USER_GUIDE.md](./USER_GUIDE.md)。

若你手邊有一份外部 BD（例如 Mobalytics 詳細攻略），這份 JSON **不是** 網頁的完整鏡像，而是 overlay 在遊戲中「即時輔助」所需的最小結構化資料。

**從攻略產生 JSON：** [CREATE_BUILD.md](./CREATE_BUILD.md)（AI Prompt、校對流程）。  
**手動編輯 schema：** 本文件為單一真相來源。

| 我要… | 讀哪裡 |
|--------|--------|
| 用 AI 從 Mobalytics 生成初稿 | CREATE_BUILD.md |
| 查欄位語意、UI 是否支援 | 本文件 |
| 看 overlay 卡片長什麼樣 | USER_GUIDE.md |
| AI 產出鬆散初稿（draft-1） | [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md) |

---

## Schema 版本

| `schemaVersion` | 路徑 | 類別 | 說明 |
|-----------------|------|------|------|
| `"draft-1"` | `data/build/.drafts/` | **AI 初稿**（獨立類別） | 鬆散自由文字；不可直接用於 Overlay。見 [BUILD_JSON_DRAFT.md](./BUILD_JSON_DRAFT.md) |
| `"1.0"` | `data/build/` | **Published 1.0**（唯一支援的 published schema） | catalog 強綁定 + locale refs；Overlay／BD Manager runtime 自 I030-09 起只讀寫此版本 |
| `2` | `data/build/` | **Legacy（已停止支援）** | 舊版 runtime schema；I030-09 已 offline migrate 至 `"1.0"`，不再被 runtime 接受 |

> `draft-1` 是 AI 初稿的獨立 schema 類別，與 published build 版本線（Legacy `2` → `"1.0"`）無關，不在本文件主要描述範圍。

Draft **不得** 寫入 `data/build/`。發布流程見 [CREATE_BUILD.md](./CREATE_BUILD.md)。

---

## 目的

Build JSON 讓 POE2 Area Overlay 在讀取 `Client.txt`、知道目前角色等級與所在區域時，能額外顯示：

| 功能 | 資料來源 | 使用者看到什麼 |
|------|----------|----------------|
| **裝備建議** | 當前 stage 的 `gear[]`（或 `gearSameAsPrevious` 沿用上一 stage）+ 角色等級 | Equipment 卡片：底材、詞綴 tier |
| **技能配置** | `stages[].skillLinks`（可含 `weaponSet`） | Skills 卡片：多語顯示 + **S1/S2** 標籤 |
| **階段轉換** | 相鄰 `stages` 的技能差異 | Transition 卡片：下一階段新增的主動／輔助／精魂寶石與屬性需求變化 |
| **天賦（部分）** | `stages[].passivePoints` | Passives 卡片標題列：已點／雙持套裝分配（**不含具體天賦節點**） |
| **區域額外提示** | 根 `extraHints`（及可選的 `sections` / `maps` / `towns`） | Area 卡片第二段提示文字 |

同一檔案在後端有 **雙重角色**：

1. **`BuildInfo`**（`src-tauri/src/build_data.rs`）— 供前端 Build 卡片讀取。
2. **`BuildOverride`**（`src-tauri/src/area_hints.rs`）— 在載入 `catalog.db` areas 後，疊加該 BD 專屬的區域提示覆寫。

因此一個 build 檔可以同時描述「怎麼配裝／配技能」與「這條 BD 在哪些地圖要多提醒什麼」。

---

## 檔案位置與啟用方式

- 路徑：`data/build/<名稱>.json`
- 設定：Overlay 設定面板 → **Build file** 下拉選單（列出 `data/build/` 下所有 `.json`）
- 選定後會：
  - 載入 Build 卡片資料；
  - 呼叫 `reload_area_hints`，把該檔的區域覆寫合併進提示系統；
  - 監聽 `data/build/` 目錄變更，存檔後自動熱更新。

建議檔名與 JSON 內的 `id` 一致（例如 `ice-shot-snipe-ranger-leveling.json` ↔ `"id": "ice-shot-snipe-ranger-leveling"`）。

---

## Build JSON 1.0 Schema

> **Breaking change**：1.0 與 Legacy v2 不向下相容。v2 → 1.0 的升級由 I030-09 實作 migration；BD Manager 可對已存在的 v2 build 執行升級。

### 頂層結構概覽

```json
{
  "schemaVersion": "1.0",
  "id": "...",
  "name": "...",
  "gameVersion": "...",
  "language": "zh-TW",
  "source": { ... },
  "character": { ... },
  "tags": [ ... ],
  "overview": "...",
  "stages": [
    {
      "id": "...",
      "label": "...",
      "levelRange": [1, 30],
      "skillLinks": [ ... ],
      "mainSkillRefs": [ ... ],
      "gear": [ ... ]
    }
  ],
  "extraHints": [ ... ]
}
```

### 元資料欄位

| 欄位 | 說明 | 多語 |
|------|------|------|
| `schemaVersion` | 固定 `"1.0"` | — |
| `id` | 唯一識別，建議等同檔名（不含 `.json`） | 不多語 |
| `name` | BD 顯示名稱（自由文字） | 不多語（build 作者撰寫語言） |
| `gameVersion` | 如 `0.4 TLotD` | 不多語 |
| `language` | build 自由文字欄位的撰寫語言（`sourceLocale`）：`zh-CN`/`zh-TW`/`en`。不影響 catalog refs 的多語顯示，catalog refs 由 shared resolver + `displayLocale` 解析 | — |
| `source` | 出處（`site`、`author`、`url`、`updatedAt`） | 不多語 |
| `character.classes` | 適用基底職業（自由文字，可多個） | 不多語 |
| `character.ascendancies` | 推薦昇華；升級 BD 可 `[]` | 不多語 |
| `tags` | 如 `開荒`、`速刷` | 不多語 |
| `overview` | BD 摘要（自由文字） | 不多語 |

> 上述元資料欄位的多語顯示不在 I030 v1 範圍；若後續需求出現，另開 task 處理。

### `stages[]` — 等級階段

| 欄位 | 說明 |
|------|------|
| `id` | 穩定英文 id，如 `level-1-30` |
| `label` | 階段標籤（自由文字） |
| `levelRange` | `[min, max]` 閉區間 |
| `skillLinks` | 技能連結陣列，見下 |
| `mainSkillRefs` | 升級優先順序，gem slug 陣列，見下 |
| `passivePoints` | 天賦點數摘要，見下 |
| `passives` | 天賦節點列表（預設 `[]`） |
| `gear` | 裝備計畫陣列，見下 |
| `gearSameAsPrevious` | `true` 時沿用上一 stage 裝備計畫 |
| `transition` | 預留，自由文字（UI 未顯示） |
| `notes` | 預留，自由文字（UI 未顯示） |

#### `skillLinks` — 技能連結

每條為物件：

```json
{ "gemRefs": ["Ice_Shot", "Elemental_Armament", "Rapid_Attacks"], "weaponSet": "set1" }
```

| 欄位 | 說明 |
|------|------|
| `gemRefs` | gem slug 陣列，對應 `CATALOG_LOCALE_SCHEMA.md` skills 的 `slug`（poe2db page slug，如 `Ice_Shot`）。顯示名透過 shared locale resolver 從 catalog 解析 |
| `weaponSet` | 可選 `"set1"` / `"set2"`；Skills 卡片顯示 **S1** / **S2** 標籤 |

第一個 slug 為主技能（主動技能），後續為輔助寶石。精魂技能連結同樣用 slug 表示。

#### `mainSkillRefs` — 升級優先順序

```json
"mainSkillRefs": ["Ice_Shot", "Snipe", "Freezing_Salvo"]
```

- 每個元素為 gem slug，對應 `skillLinks` 中出現的主動技能。
- 順序代表升級優先級：越靠前越優先。
- 只列「需要持續升級」的主動技能；不需再升的技能不列入（與 Legacy `mainSkills` 語意相同，欄位名改為 `mainSkillRefs` 以明確使用 slug）。

**程式效果：**
- Skills 卡片：命中 `mainSkillRefs` 的寶石加粗。
- Transition 卡片：下一 stage 新增且在 `mainSkillRefs` 中的技能，顯示當時可裝備的最高技能等級；不在列表中的顯示初始等級。

#### `gear[]` — 裝備計畫

```json
{
  "id": "main-bow",
  "slot": "weapon",
  "baseRefs": ["Crude_Bow", "Short_Bow", "Recurve_Bow"],
  "affixes": [
    {
      "modFamily": "PhysicalDamage",
      "generationType": "prefix"
    }
  ],
  "weaponSet": "set1"
}
```

| 欄位 | 說明 |
|------|------|
| `id` | 穩定識別，如 `main-bow` |
| `slot` | 槽位類型（`weapon`、`offhand`、`helm`、`body`、`gloves`、`boots`、`ring`、`amulet`、`belt`） |
| `baseRefs` | item slug 陣列，對應 `CATALOG_LOCALE_SCHEMA.md` item bases 的 `item_slug`（如 `Crude_Bow`）。槽位顯示名、`group`、`category` 由 catalog 透過 `slot` + `baseRefs` derive，**不再存入 JSON** |
| `affixes[]` | 詞綴建議列表 |
| `affixes[].modFamily` | modifier family id，對應 `CATALOG_LOCALE_SCHEMA.md` modifiers 的 primary id（如 `PhysicalDamage`）。已是 catalog stable id |
| `affixes[].generationType` | `"prefix"` 或 `"suffix"` |
| `weaponSet` | 可選 `"set1"` / `"set2"`；雙武器套裝 BD 標示槽位歸屬 |

#### `gearSameAsPrevious`

第二個 stage 起可設 `"gearSameAsPrevious": true`，表示本 stage **沿用上一 stage 的裝備計畫**。設此旗標時 `gear` 應為 `[]`；執行期由 `resolveStageGear`（`src/utils/buildSchema.ts`）遞迴解析。

#### `passivePoints`

```json
"passivePoints": { "total": 12, "weaponSet1": 1, "weaponSet2": 1 }
```

顯示在 Passives 卡片標題（總點數、武器套裝 1/2 分配）。不含具體節點。

### `extraHints` — BD 專屬區域提示

```json
"extraHints": [
  { "areaRef": "Dragon_Wetlands", "hint": "記得拿 Herald of Ice 精神寶石" }
]
```

| 欄位 | 說明 |
|------|------|
| `areaRef` | stable area id（poe2db page slug），對應 `CATALOG_LOCALE_SCHEMA.md` area identity |
| `hint` | 進入該區域時 Area 卡片顯示的第二段提示（自由文字，不多語） |

> `areaRef` 使用 stable id；catalog loader 透過 area `clientNames` aliases 從 `Client.txt` 原文解析對應 area，不依賴顯示名。

### Migration contract

| 欄位 | v2（Legacy） | 1.0 |
|------|-------------|-----|
| `schemaVersion` | `2` | `"1.0"` |
| `skillLinks` item | 字串或 `{ link, weaponSet }` | `{ gemRefs, weaponSet }` |
| `mainSkills` | 英文名稱陣列 | 改為 `mainSkillRefs`（gem slug 陣列） |
| `gear[].basePool` | 繁中底材全名陣列 | 改為 `baseRefs`（item_slug 陣列） |
| `gear[].label` / `group` / `category` | 繁中自由文字 | 移除；從 catalog derive |
| `extraHints[].name` | 繁中區域名 | 移除；改用 `areaRef`（stable id） |

v2 → 1.0 升級需要 catalog lookup（從繁中名稱 / 英文名稱解析出 stable id / slug）。  
**I030-09 已執行**：兩份內建 leveling guide（`ice-shot-snipe-ranger-leveling.json`、`twister-huntress-leveling.json`）與 `onboarding-sample.json` 透過 catalog 一次性離線 migrate 至 `"1.0"`；Overlay 與 BD Manager runtime 自此 **只接受 `schemaVersion: "1.0"`**，不再嘗試在啟動時做 v2 → 1.0 即時轉換。  
若手上有 v2 檔，請以 catalog（gem slug、`item_slug = category|item_slug`、area `stable_id`）對應為 1.0 後再放回 `data/build/`；未對應的 ref 在 UI 會顯示原始 ref 並寫入 `logs/overlay.log` 警告。

#### baseRefs 格式說明

`item_slug` 採 catalog 的複合鍵 `category|item_slug`（如 `Bows|Crude_Bow`、`Helmets|Furtive_Wraps`），與 `catalog.db` `item_bases` 表完全一致。BD Manager 在儲存時直接使用該複合 slug，Overlay runtime 透過 catalog lookup 得到顯示名與 `requirement_level`；任何僅含 `item_slug` 短名（無 `category|` 前綴）的舊資料都需離線補齊 category 前綴。

#### 解析失敗的 fallback

| Ref | Catalog 查無對應時的行為 |
|------|--------------------------|
| `gemRefs[]` / `mainSkillRefs[]` | UI 將 slug 以底線轉空白後直接顯示（例如 `Lightning_Arrow` → `Lightning Arrow`），並標 `build-card__skill-missing`；`logs/overlay.log` 警告 |
| `baseRefs[]` | UI 顯示原始 ref（`Bows|Crude_Bow`），裝備卡片不渲染詞綴 tier；BD Manager 卡片顯示「未對應的 baseRef」摘要 |
| `extraHints[].areaRef` | 該條 hint 整條丟棄，`logs/overlay.log` 警告 `extraHints areaRef not found in catalog` |

---

## Legacy Build JSON v2 Schema（歷史紀錄；runtime 不再支援）

> **歷史紀錄**：`schemaVersion: 2` 自 I030-09 起 **不再被 Overlay/BD Manager runtime 接受**；下列章節保留作為 migration 對照與閱讀舊檔的參考。新建 build 與內建 sample／leveling guide 一律使用 `"1.0"`。

### 頂層結構（v2）

```json
{
  "schemaVersion": 2,
  "id": "...",
  "name": "...",
  "gameVersion": "...",
  "language": "zh-TW",
  "source": { ... },
  "character": { ... },
  "tags": [ ... ],
  "overview": "...",
  "stages": [
    {
      "id": "...",
      "label": "...",
      "levelRange": [1, 30],
      "skillLinks": [ ... ],
      "mainSkills": [ ... ],
      "gear": [ ... ]
    }
  ],
  "extraHints": [ ... ]
}
```

### Legacy `skillLinks`

每條為**字串**（舊格式）或**物件**：

```json
"Ice Shot - Elemental Armament II - Rapid Attacks II"
```

```json
{ "link": "Ice Shot - Elemental Armament II", "weaponSet": "set1" }
```

寶石名**英文**，以 `" - "` 分隔。

### Legacy `gear[]`

```json
{
  "id": "main-bow",
  "slot": "weapon",
  "label": "弓",
  "group": "雙手武器",
  "category": "弓",
  "basePool": ["粗製弓", "短弓", "反曲弓"],
  "affixes": [
    {
      "label": "物理點傷",
      "modFamily": "PhysicalDamage",
      "generationType": "前綴"
    }
  ]
}
```

- `basePool`：底材**繁中全名**陣列；依角色等級從池中選底材。
- `group` / `category`：對應 `catalog.db` 分類（繁中）。

### Legacy `extraHints`

```json
"extraHints": [
  { "name": "龍蜥濕地", "hint": "記得拿 Herald of Ice 精神寶石" }
]
```

`name` 必須與 `catalog.db` areas 繁中顯示名及遊戲 `Client.txt` 的區域名完全一致。

### Legacy 進階區域覆寫

根層還可包含（由 `area_hints.rs` 讀取）：

- `sections[]` — 整段章節的城鎮／地圖提示
- `maps` / `areas` — 以地圖名為 key 覆寫 `hint`、`rewards`、`townHint`
- `towns` — 以城鎮名為 key 覆寫 `defaultHint`

這些在 1.0 schema 下語意不變，但 1.0 版本的 `extraHints` 改用 `areaRef`（stable id）。

### BD Manager 可編輯範圍（1.0，I030-09 起）

BD Manager 結構化編輯 1.0 欄位：`name`、`tags`、`source`、`character`（多選）、`language`（`zh-CN`／`zh-TW`／`en`）、`overview`；`stages[]` 的 `label`、`levelRange`、`skillLinks`（`gemRefs`）、`mainSkillRefs`、`gear`（`baseRefs` + 詞綴；含「與上一階段相同」）；`extraHints[]`（`areaRef`）。`id`／`gameVersion` 唯讀。存檔使用 pretty-print、UTF-8 無 BOM、LF，固定 `schemaVersion: "1.0"`；BD Manager **拒絕** 開啟任何 `schemaVersion != "1.0"` 的檔案並在 UI 顯示錯誤。

BD Manager UI 內部仍保留 `slot`／`group`／`category`／顯示名等 **derived 欄位** 來驅動 picker 與摘要列，但這些都從 catalog 解析，不寫回 JSON。

---

## 與其他資料檔的依賴

| 資料檔 | Build JSON 1.0 如何使用 | Legacy v2 |
|--------|-----------------------|-----------|
| `catalog.db` gems tables | `skillLinks[].gemRefs`、`mainSkillRefs` — slug 解析多語顯示、輔助屬性／精魂計算 | 英文名校驗、繁中顯示 |
| `catalog.db` item_bases table | `gear[].baseRefs` — item_slug 解析底材顯示名、`requirement_level` | `gear.basePool` 繁中名 |
| `catalog.db` modifiers tables | `gear[].affixes.modFamily` → 當級 tier 推薦（不變） | 相同 |
| `catalog.db` areas tables | `extraHints[].areaRef` — stable area id 解析顯示名與 Client.txt lookup | `extraHints.name` 繁中名精確比對 |
| `Client.txt` | 角色等級、當前區域 — 決定 stage 與裝備 tier（不變） | 相同 |

Build JSON **不** 複製上述大表內容，只引用 stable id / slug。

---

## Overlay 卡片對照

選定 build 且進入遊戲區域後，卡片堆疊大致為：

```
Area（catalog.db areas + extraHints）
  ↓
Equipment（stages[].gear @ 當前等級；含 gearSameAsPrevious 解析）
  ↓
Skills（stages[].skillLinks @ 當前等級；可含 S1/S2）
  ↓
Passives（passivePoints；passives 列表通常為空）
  ↓
Transition（若尚有下一 stage：比較 skillLinks 差異）
  ↓
Collection（Must 收集任務等，來自 catalog.db areas rewards priority `M`）
```

Transition 卡片在 **最後一個 stage** 之後自動隱藏。

---

## 支援狀態總表

### 1.0 Schema（runtime 唯一支援版本，I030-09 起）

| 區塊 | 欄位 | 狀態 |
|------|------|------|
| 元資料 | `id`, `source`, … | 可寫；多數未在 UI 展示 |
| 裝備 | `stages[].gear[]`（`baseRefs`）、`gear[].weaponSet` | **已支援**（slot 與 group/category 由 catalog 從首個可解析的 `baseRef` derive） |
| 裝備 | `stages[].gearSameAsPrevious` | **已支援** |
| 技能 | `stages[].skillLinks`（`gemRefs`）、`mainSkillRefs` | **已支援**（gem slug 經 catalog 解析多語顯示名；命中 `mainSkillRefs` 加粗） |
| 天賦 | `passivePoints` | **部分支援**（僅點數摘要） |
| 天賦 | `passives[]` | 結構支援，**內容未使用** |
| 轉換文案 | `stages[].transition`, `notes` | 預留，**UI 未顯示** |
| 區域 | `extraHints`（`areaRef`） | **已支援**（stable area id 經 catalog 解析回 Client.txt 顯示名） |
| 區域 | `sections`, `maps`, `towns` | **已支援**（後端覆寫） |
| 被動樹節點 | — | **不支援** |

### Legacy v2 Schema（不再支援）

| 區塊 | 欄位 | 狀態 |
|------|------|------|
| 全部 | — | **runtime 不再讀取**；如有舊檔需先離線 migrate（見 [Migration contract](#migration-contract)） |

---

## 參考範例

| 檔案 | 說明 |
|------|------|
| [`ice-shot-snipe-ranger-leveling.json`](../data/build/ice-shot-snipe-ranger-leveling.json) | 單武器（弓）+ `gemRefs` + `baseRefs`（1.0） |
| [`twister-huntress-leveling.json`](../data/build/twister-huntress-leveling.json) | 雙武器套裝 + `weaponSet` + `gemRefs` / `baseRefs`（1.0） |
| [`onboarding-sample.json`](../data/build/onboarding-sample.json) | 最小 1.0 範例（單 stage、單 `extraHints`，供新使用者首啟動展示） |

### ice-shot-snipe-ranger-leveling

- 檔案：[`data/build/ice-shot-snipe-ranger-leveling.json`](../data/build/ice-shot-snipe-ranger-leveling.json)
- 出處：[Mobalytics — Ice Shot Snipe Ranger Leveling](https://mobalytics.gg/poe-2/builds/ice-shot-snipe-ranger-leveling)

該檔展示了 1.0：三階段 `stages`（1–30、31 轉換、31–58）；第一 stage 含完整 `gear[]` 使用 `baseRefs`；31 級轉換 stage 使用 `gearSameAsPrevious`；弓系底材 slug 池與傷害向詞綴；`passives` 留空；`extraHints` 預設 `[]`。原始檔案於 I030-09 透過 catalog 一次性 migrate。

### twister-huntress-leveling

- 檔案：[`data/build/twister-huntress-leveling.json`](../data/build/twister-huntress-leveling.json)
- 出處：[Mobalytics — Twister Huntress Levelling](https://mobalytics.gg/poe-2/builds/twister-huntress-levelling)

該檔展示了 1.0：三階段（1–14、15–28、29–58+）；雙武器套裝 `skillLinks` 物件 + `weaponSet` + `gemRefs`；三階段各含完整 `gear[]`（`baseRefs`）；`ascendancies: []`；`extraHints: []`。原始檔案於 I030-09 透過 catalog 一次性 migrate。

---

## 編碼與格式

與專案其他 JSON 相同：**UTF-8 無 BOM**、LF 換行。stable id / slug 使用 poe2db locale-independent page slug 格式（如 `Ice_Shot`、`Crude_Bow`、`Dragon_Wetlands`），不含空格。

詳見 [ENCODING.md](./ENCODING.md)。
