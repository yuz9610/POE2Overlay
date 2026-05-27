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

BD Manager 可將 `draft-1` 依 `data/catalog.db` 轉成 1.0 candidate：自由文字技能、底材、詞綴與區域會嘗試匹配到 catalog refs；低信心或未匹配項會在 UI 標記，且發布 gate 要求所有 refs 都是 catalog 中存在的 valid ref。

---

## 目的

Build JSON 讓 POE2 Area Overlay 在讀取 `Client.txt`、知道目前角色等級與所在區域時，能額外顯示：

| 功能 | 資料來源 | 使用者看到什麼 |
|------|----------|----------------|
| **裝備建議** | 當前 stage 的 `gear[]`（或 `gearSameAsPrevious` 沿用上一 stage）+ 角色等級 | Equipment 卡片：底材或指定升級詞綴、詞綴 tier |
| **技能配置** | `stages[].skillLinks`（可含 `weaponSet`） | Skills 卡片：多語顯示 + **S1/S2** 標籤 |
| **階段轉換** | 下一 stage 的 `stages[].transition`（BD Manager 寫入） | Transition 卡片：進入下一階段要補的主動／輔助／精魂寶石與屬性摘要（讀 JSON，不做 skillLinks diff） |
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
| `transition` | 由 BD Manager 依相鄰 stage 技能差異計算的進場清單（歸屬當前 stage） |
| `notes` | 預留，自由文字（UI 未顯示） |

#### `transition` — 進入本階段時要補的技能（由 BD Manager 寫入）

`transition` 以 **stage 自身**為歸屬：

- `stages[0].transition`：從「空配置」進入第一階段要補的技能
- `stages[i].transition`（`i > 0`）：從 `stages[i-1]` 進入 `stages[i]` 要補的技能

結構如下（以 slug 持久化）：

```json
"transition": {
  "supports": [{ "level": 1, "gemRefs": ["Elemental_Armament"] }],
  "skills": [{ "level": 1, "gemRefs": ["Ice_Shot"] }],
  "spirits": [{ "level": 3, "gemRefs": ["Herald_of_Ice"] }],
  "attributes": {
    "from": "15-10-0",
    "to": "20-14-0",
    "delta": "+5 / +4 / +0"
  }
}
```

- `level` 對應 UI 的 `lv{n}` 分組。
- `gemRefs` 使用 gem slug，顯示時由 catalog 解析多語名稱。
- `supports` / `skills` / `spirits` 分別是新增的輔助／主動／精魂技能。
- `attributes` 為輔助屬性與精魂保留的 from → to 摘要。

此欄位由 BD Manager 在 **保存 published 1.0** 或 **draft publish 1.0** 時自動重算；不需手寫。Overlay Transition 卡片（ad-hoc-020 起）**只讀當前 stage** 的 `transition`（與 BD Manager 相同，經 `resolveStageTransition` + 共用 `StageTransitionContent`）：依 bucket 的 `level` 與 `gemRefs` 順序顯示；published 1.0 **須**帶結構化 `transition`，缺欄時 `overlay-transition` warn + UI 錯誤提示。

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
- Transition 卡片：讀**當前 stage** `transition` 的 bucket；顯示格式與 BD Manager 一致（`Supports lv{n}:` + gem 名稱）。

#### `gear[]` — 裝備計畫

```json
{
  "id": "main-bow",
  "slot": "weapon",
  "categorySlug": "Bows",
  "baseRefs": ["Bows|Crude_Bow", "Bows|Short_Bow", "Bows|Recurve_Bow"],
  "affixes": [
    {
      "modFamily": "PhysicalDamage",
      "generationType": "prefix"
    }
  ],
  "upgradeByAffix": {
    "modFamily": "PhysicalDamage",
    "generationType": "prefix"
  },
  "weaponSet": "set1"
}
```

| 欄位 | 說明 |
|------|------|
| `id` | 穩定識別，如 `main-bow` |
| `slot` | 槽位類型（`weapon`、`offhand`、`quiver`、`helm`、`body`、`gloves`、`boots`、`ring`、`amulet`、`belt`） |
| `categorySlug` | **可選**。穩定 category 鍵（poe2db page slug，例如 `Bows`、`Body_Armours`、`Rings`）。BD Manager 用它鎖定使用者選的「標籤」分類，使選擇能跨 locale 切換與空 `baseRefs` 保留。未提供時 Overlay/BD Manager 會以首個可解析的 `baseRef` 推導，向後相容舊 1.0 JSON |
| `baseRefs` | item slug 陣列，對應 `CATALOG_LOCALE_SCHEMA.md` item bases 的 `item_slug`（如 `Bows|Crude_Bow`）。可為空 `[]`（例如僅用 `categorySlug` 保留分類） |
| `affixes[]` | 詞綴建議列表 |
| `affixes[].modFamily` | modifier family id，對應 `CATALOG_LOCALE_SCHEMA.md` modifiers 的 primary id（如 `PhysicalDamage`）。已是 catalog stable id |
| `affixes[].generationType` | `"prefix"` 或 `"suffix"` |
| `affixes[].sourceType` | **可選**（I032-04 follow-up 2 起）。Catalog 穩定英文 `source_type`：`"normal"`（基礎）／`"essence"`（精髓）／`"perfect_essence"`（EssencePerfect 精髓）／`"desecrated"`（褻瀆詞綴）。BD Manager 詞綴 picker 以 6 個 sub-tab（`normal/essence/perfect_essence × prefix/suffix`）顯示；當同一 `modFamily` 可從多個 source 取得（如 `ColdDamage` 同時存在於 `normal` 與 `essence`）時，這個欄位讓使用者的選擇精確還原。`desecrated` 目前不出現在 BD Manager UI（保留型別供未來開放）；缺欄位的既有 1.0 JSON 視為未指定，BD Manager 顯示時暫歸入 `normal` 對應 sub-tab |
| `affixes[].template` | **可選**（I032-04 follow-up 4 起）。Templatized `mod_text` 字串（數字範圍與裸數字以 `#` 取代），用以在 `modFamily` 之下精確指認該詞綴模板（例：Wand `WeaponDamageTypePrefix` 同時展開為 `"#% 增加法術傷害"`、`"#% 增加火焰傷害"` ⋯⋯ 等多條詞綴模板，僅靠 `modFamily` 無法唯一識別）。BD Manager 寫入時以 catalog 端 `GearAffixOption.template` 為來源；缺欄位的既有 1.0 JSON 仍可載入，picker 會在當下 tab 內若 `modFamily` 對應唯一模板則自動套用，否則保留為 legacy chip 等待使用者再選一次 |
| `affixes[].attributeCodes` | **不寫入 BD JSON**（I032-04 follow-up 7 起 — 此列僅為文件說明，schema 1.0 不含此欄位）。Catalog 端 `GearAffixOption.attributeCodes: string[]` 列出該詞綴所及的屬性 variant（`"str"`／`"dex"`／`"int"`／`"str_dex"`／`"str_int"`／`"dex_int"`／`"str_dex_int"`），純粹給 BD Manager picker label 用（例：`[基礎 後綴] [力, 力敏, 力智] +# 力量`）；當 bucket 覆蓋 base 的所有 attribute variant 時自動省略。`BuildGearAffix` 故意不包含此欄位 — 詞綴身分由 `(modFamily, generationType, sourceType, template)` 確定，attribute_codes 只是顯示用 disambiguator |
| `upgradeByAffix` | **可選**（I032-04 follow-up 8 起）。同 `BuildGearAffix` 結構，必須對應本裝備計畫中的一條優先詞綴。預設沒有此欄位時，Equipment 卡片標題依 `baseRefs` 與角色等級顯示建議底材；設定後，標題改顯示這條詞綴在當前等級可找的 tier（例如「弓 火焰點傷 P4」），用於「底材不重要，找到帶某條詞綴 tier N 的物品就換」的升級語意。`categorySlug` 或可解析 `baseRefs` 仍需存在，讓程式知道要在哪個 item category 計算 tier |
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

BD Manager 結構化編輯 1.0 欄位：`name`、`tags`、`source`、`character`（多選）、`language`（`zh-CN`／`zh-TW`／`en`）、`overview`；`stages[]` 的 `label`、`levelRange`、`skillLinks`（`gemRefs`）、`mainSkillRefs`、`gear`（`baseRefs` + 詞綴 + `upgradeByAffix`；含「與上一階段相同」）；`extraHints[]`（`areaRef`）。`id`／`gameVersion` 唯讀。存檔使用 pretty-print、UTF-8 無 BOM、LF，固定 `schemaVersion: "1.0"`；BD Manager **拒絕** 開啟任何 `schemaVersion != "1.0"` 的檔案並在 UI 顯示錯誤。

BD Manager UI 內部仍保留 `slot`／`group`／`category`／顯示名等 **derived 欄位** 來驅動 picker 與摘要列，但這些都從 catalog 解析，不寫回 JSON。

Draft conversion（I032-04）會在 Draft detail 中生成同一套 1.0 編輯表單。發布前 Rust 端會重新驗證 `gemRefs`、`mainSkillRefs`、`baseRefs`、`modFamily`、`areaRef` 是否存在於 `catalog.db`；無效 ref（例如不在 catalog 的 slug）會阻止寫入 `data/build/`，但空 `baseRefs` 允許發布。

---

## 與其他資料檔的依賴

| 資料檔 | Build JSON 1.0 如何使用 | Legacy v2 |
|--------|-----------------------|-----------|
| `catalog.db` gems tables | `skillLinks[].gemRefs`、`mainSkillRefs` — slug 解析多語顯示、輔助屬性／精魂計算 | 英文名校驗、繁中顯示 |
| `catalog.db` item_bases table | `gear[].baseRefs` — item_slug 解析底材顯示名、`requirement_level`；`categorySlug` 提供空底材池時的 category identity | `gear.basePool` 繁中名 |
| `catalog.db` modifiers tables | `gear[].affixes.modFamily` → 當級 tier 推薦；`gear[].upgradeByAffix` 可取代底材成為標題升級目標 | 相同 |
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
Transition（當前 stage 含 `transition` 時：讀 persisted JSON）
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
| 裝備 | `stages[].gear[]`（`baseRefs`、`categorySlug`、`upgradeByAffix`）、`gear[].weaponSet` | **已支援**（slot 與 group/category 由 catalog 從 `categorySlug` 或首個可解析的 `baseRef` derive；BD Manager 支援 `weapon`、`offhand`、`quiver`、`helm`、`body`、`gloves`、`boots`、`ring`、`amulet`、`belt`；`upgradeByAffix` 可讓 Overlay 以指定詞綴 tier 取代底材升級提示） |
| 裝備 | `stages[].gearSameAsPrevious` | **已支援** |
| 技能 | `stages[].skillLinks`（`gemRefs`）、`mainSkillRefs` | **已支援**（gem slug 經 catalog 解析多語顯示名；命中 `mainSkillRefs` 加粗） |
| 天賦 | `passivePoints` | **部分支援**（僅點數摘要） |
| 天賦 | `passives[]` | 結構支援，**內容未使用** |
| 階段進場清單 | `stages[].transition` | **已支援**（BD Manager 保存/發布時寫入；Overlay **只讀** persisted JSON，依 `lv{n}` 分桶與 bucket 內 `gemRefs` 順序顯示；**無** skillLinks diff fallback；缺欄時 warn + 錯誤提示） |
| 備註文案 | `notes` | 預留，**UI 未顯示** |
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
