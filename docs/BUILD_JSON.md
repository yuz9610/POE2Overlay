# Build JSON 說明

> **文檔目的**：本文件是 `data/build/*.json` schema、欄位語意、程式支援範圍與 Overlay 卡片對照的單一真相來源。  
> **不負責**：從外部攻略生成 JSON 的流程與 prompt 在 [CREATE_BUILD.md](./CREATE_BUILD.md)；玩家界面說明在 [USER_GUIDE.md](./USER_GUIDE.md)。

本文件說明 `data/build/*.json` 的用途、包含哪些內容、程式實際支援到哪裡，以及與其他資料檔的關係。玩家視角的界面說明見 [USER_GUIDE.md](./USER_GUIDE.md)。

若你手邊有一份外部 BD（例如 Mobalytics 詳細攻略），這份 JSON **不是** 網頁的完整鏡像，而是 overlay 在遊戲中「即時輔助」所需的最小結構化資料。

**從攻略產生 JSON：** [CREATE_BUILD.md](./CREATE_BUILD.md)（AI Prompt、校對流程）。  
**手動編輯 schema：** 本文件為單一真相來源。

| 我要… | 讀哪裡 |
|--------|--------|
| 用 AI 從 Mobalytics 生成初稿 | CREATE_BUILD.md |
| 查欄位語意、UI 是否支援 | 本文件 |
| 看 overlay 卡片長什麼樣 | USER_GUIDE.md |

---

## 目的

Build JSON 讓 POE2 Area Overlay 在讀取 `Client.txt`、知道目前角色等級與所在區域時，能額外顯示：

| 功能 | 資料來源 | 使用者看到什麼 |
|------|----------|----------------|
| **裝備建議** | 根 `gear[]` + 當前 stage 的 `gearOverrides`（武器）+ 角色等級 | Equipment 卡片：底材、詞綴 tier |
| **技能配置** | `stages[].skillLinks`（可含 `weaponSet`） | Skills 卡片：繁中連結 + **S1/S2** 標籤 |
| **階段轉換** | 相鄰 `stages` 的技能差異 | Transition 卡片：下一階段新增的主動／輔助／精魂寶石與屬性需求變化 |
| **天賦（部分）** | `stages[].passivePoints` | Passives 卡片標題列：已點／雙持套裝分配（**不含具體天賦節點**） |
| **區域額外提示** | 根 `extraHints`（及可選的 `sections` / `maps` / `towns`） | Area 卡片第二段提示文字 |

同一檔案在後端有 **雙重角色**：

1. **`BuildInfo`**（`src-tauri/src/build_data.rs`）— 供前端 Build 卡片讀取。
2. **`BuildOverride`**（`src-tauri/src/area_hints.rs`）— 在載入 `areas.json` 後，疊加該 BD 專屬的區域提示覆寫。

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

## 頂層結構概覽

```json
{
  "schemaVersion": 1,
  "id": "...",
  "name": "...",
  "gameVersion": "...",
  "language": "zh-TW",
  "source": { ... },
  "character": { ... },
  "tags": [ ... ],
  "overview": "...",
  "gear": [ ... ],
  "stages": [ ... ],
  "extraHints": [ ... ]
}
```

`schemaVersion` 目前僅作版本標記，程式未強制校驗。

### 元資料（`id` / `name` / `source` / `character` / `tags` / `overview`）

| 欄位 | 用途 | UI 支援 |
|------|------|---------|
| `id` | 唯一識別，建議等同檔名（不含 `.json`） | 間接（設定選檔） |
| `name` | BD 顯示名稱（繁中） | **尚未**在 overlay 卡片顯示；供維護者辨識 |
| `gameVersion` | 例如 `0.4 TLotD` | **尚未**顯示 |
| `language` | 固定 `zh-TW` | 約定用語，非執行期切換 |
| `source` | 出處（網站、作者、URL、更新日） | **尚未**顯示；追溯用 |
| `character.classes` | 適用基底職業（繁中，可多個，如 `遊俠`、`女獵手`） | **尚未**直接顯示 |
| `character.ascendancies` | 推薦昇華（繁中）；**升級 BD 可留空 `[]`** | **尚未**直接顯示 |
| `tags` | 如 `開荒`、`速刷` | **尚未**顯示 |
| `overview` | 一兩句 BD 摘要 | **尚未**顯示 |

這些欄位現在主要是 **文件化與維護用途**；核心執行期行為來自 `gear`、`stages`、`extraHints`。

---

## `gear[]` — 裝備計畫

描述「這條 BD 在各槽位優先找什麼底材、什麼詞綴」。程式 **不** 存具體掉落的單件裝備，只存 **規則**。

### 每個槽位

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

| 欄位 | 說明 |
|------|------|
| `group` / `category` | 對應 `data/poe2_item_bases_tw.json`、`data/poe2_modifiers_tw.json` 的分類 |
| `basePool` | 劇情升級路線上的底材 **繁中全名**；依角色等級從池中選「當前可用 + 即將解鎖」底材 |
| `affixes[].modFamily` | 對應 poe2db 詞綴 family；少數別名由後端展開（如 `ElementalDamage` → 火/冰/電點傷） |
| `affixes[].generationType` | `前綴` 或 `後綴` |
| `weaponSet` | 可選 `set1` / `set2`；雙武器套裝 BD 標示該槽屬哪套（長矛 S1/S2、權杖 S1 等） |

### 程式行為

- 依 **Client.txt 解析出的角色等級** 選 stage，再合併裝備列表（`src/utils/buildGear.ts`：`gearOverrides` 武器 + 根 `gear` 飾品）。
- 依角色等級查詞綴 tier（`item_mod_data.rs`）。
- Equipment 卡片標題列可逐槽切換；空 `gear` 則顯示 *No equipment plan configured*。

### 目前取捨

- 實務上常只建模 **傷害相關** 槽位（弓、箭袋、鞋、手套、戒指、項鍊）。
- 生命、抗性、閃避等生存向詞綴 **可以** 寫進 JSON，但現有 BD 範例多未納入。
- 根 `gear` 為 **全 BD 共用** 飾品與（可選）Act1 簡化武器；`stages[].gearOverrides` **已支援**：若某 stage 的 `gearOverrides` 含武器／權杖條目，Equipment 卡片在該等級段改顯示 override 武器 + 根 `gear` 飾品（見 `src/utils/buildGear.ts`）。

---

## `stages[]` — 等級階段

一條 BD 通常對應多個升級階段（前期 / 轉換點 / 後期）。Overlay 依 **角色等級** 選當前 stage，並用 **相鄰 stage** 驅動 Transition 卡片。

### 每個 stage

```json
{
  "id": "level-31-swap",
  "label": "31 級轉換",
  "levelRange": [31, 31],
  "skillLinks": [
    "Ice Shot - Elemental Armament II - Rapid Attacks II - Ice Bite II"
  ],
  "mainSkills": ["Ice Shot", "Snipe"],
  "passivePoints": { "total": 12, "weaponSet1": 1, "weaponSet2": 1 },
  "passives": [],
  "gearOverrides": [],
  "transition": [],
  "notes": []
}
```

### `levelRange` 與 stage 選擇

- 格式：`[最低等級, 最高等級]`，閉區間。
- 若多個 stage 重疊（例如 `[31,31]` 與 `[31,58]`），程式選 **區間更窄** 的那個（`src/utils/buildStage.ts`）。
- **慣例**：轉換當級寫成單點（如 `[31,31]`），後續穩定配置寫 `[31,58]`。
- **順序**：`stages` 陣列應按等級遞增；Transition 比較的是「當前 stage」與「陣列中下一個 stage」。

### `skillLinks` — **已完整支援**

每條為 **字串**（舊格式）或 **物件**：

```json
"Twister - Frost Nexus - Elemental Armament II"
```

```json
{ "link": "Twister - Frost Nexus", "weaponSet": "set2" }
```

- 主技能與輔助以 `" - "` 分隔；`link` 內寶石名 **英文**。
- `weaponSet`：可選 `"set1"` | `"set2"`，對應 PoE2 武器套裝；Skills 卡片顯示 **S1** / **S2** 標籤。精魂／印記等無套裝綁定可省略。
- 寶石 slug：空格 → 底線（`Ice Shot` → `Ice_Shot`）。
- UI 顯示繁中；`mainSkills` 命中者加粗；精魂技能自動套用精魂樣式。
- Skills 卡片標題汇总輔助力敏智與精魂占用。
- 正規化與 S1/S2 顯示：`src/utils/buildSkillLinks.ts`。

### `mainSkills` — **已支援**

`mainSkills` 是 **該 stage 內主動技能寶石的升級優先順序**，不是 `skillLinks` 的完整清單。

| 要點 | 說明 |
|------|------|
| 語意 | 列出「這個階段需要持續升級、值得優先投入寶石經驗」的主動技能 |
| 順序 | **越靠前優先級越高**（供維護者與後續提醒邏輯使用） |
| 與 `skillLinks` 的關係 | 仍在 `skillLinks` 裡出現的技能，若 **只需初始等級、不必再升**，應 **從 `mainSkills` 移除** |
| 語言 | 英文主技能名，規則同 `skillLinks` |

**什麼時候不要放進 `mainSkills`：**

- 功能性一級寶石（如部分位移、純觸發、維持型輔助），拿到 `cut_level` 或 1 級即可
- 本 stage 後期才拿、或暫時不打算升級的技能
- 仍在 `skillLinks` 中、但升級優先級低於列表末尾的技能

**程式上的效果（目前）：**

- **Skills 卡片**：名稱命中 `mainSkills` 的寶石加粗
- **Transition 卡片**：下一 stage 新增的、且在 `mainSkills` 中的主動技能，顯示等級為該 stage 起始等級可裝備的 **最高技能等級**；不在列表中的則顯示 **初始／cut 等級**（通常為 1）

**範例**（`ice-shot-snipe-ranger-leveling.json` 的 `level-31-58`）：

- `skillLinks` 含 `Wind Dancer`、`Tornado Shot`
- `mainSkills` **不含** 這兩項 → 表示連結裡仍會帶著用，但 **不列入升級優先**
- `mainSkills` 前列為 `Ice Shot`、`Snipe` 等核心輸出，順序即升級優先順序

```json
"skillLinks": [
  "Ice Shot - ...",
  "...",
  "Wind Dancer",
  "Tornado Shot - ..."
],
"mainSkills": [
  "Ice Shot",
  "Snipe",
  "Freezing Salvo",
  "Freezing Mark",
  "Escape Shot",
  "Barrage",
  "Herald of Ice",
  "Combat Frenzy"
]
```

### `passivePoints` — **部分支援**

- 顯示在 Passives 卡片標題（總點數、武器套裝 1/2 分配）。
- **不含** 具體點哪些節點。

### `passives` — **結構已定，內容未支援**

- 型別：`{ "type", "name", "note?" }[]`。
- Passives 卡片會列出項目，但 **目前所有 BD 均留空**；Mobalytics 天賦樹尚未導入。

### `gearOverrides` — **已支援（武器套裝）**

- 在特定 `stages[]` 列出該等級段專用的 **武器／權杖** 計畫（形狀同根 `gear[]` 元素，可含 `weaponSet`）。
- 若某 stage 的 `gearOverrides` 含至少一件武器或權杖，Equipment 卡片 **只替換武器部分**，根 `gear` 的鞋／手套／戒指／項鍊仍共用。
- 典型用法：Act1 根 `gear` 一把長矛；Act2+ override 為 `set1` 長矛 + `set2` 長矛 + `set1` 權杖（Malice）。

### `transition` / `notes` — **預留，UI 未顯示**

- 設計給「轉換前要準備什麼」「本階段備註」等文字段落。
- 欄位可寫入 JSON，但 **overlay 尚無卡片渲染**；`transitionStages()` 工具函式也未被 UI 使用。

---

## `extraHints` — BD 專屬區域提示（使用者維護）

```json
"extraHints": [
  { "name": "龍蜥濕地", "hint": "記得拿 Herald of Ice 精神寶石" }
]
```

| 規則 | 說明 |
|------|------|
| `name` | 必須與 `data/areas.json` 及遊戲 `Client.txt` 的 **區域名完全一致**（繁中） |
| `hint` | 進入該區域時，Area 卡片在一般提示下方額外顯示的第二段文字 |
| AI 生成 | 建議留空 `[]`，由使用者依 [CREATE_BUILD.md](./CREATE_BUILD.md) 手動填寫 |
| 進城 | 若當前區域是城鎮，會嘗試用 **上一張地圖名** 查找 `extraHints` |

### 進階：根層級區域覆寫（可選）

同一 JSON 還可包含與 `areas.json` 相同形狀的覆寫鍵（由 `area_hints.rs` 讀取，前端 Build 型別未列舉）：

- `sections[]` — 整段章節的城鎮／地圖提示
- `maps` / `areas` — 以地圖名為 key 覆寫 `hint`、`rewards`、`townHint`
- `towns` — 以城鎮名為 key 覆寫 `defaultHint`

這些會 **疊加** 在全域 `areas.json` 之上，適合同一 BD 要改動特定地圖獎勵或提示、又不想動全域區域表時使用。

---

## 與其他資料檔的依賴

| 資料檔 | Build JSON 如何使用 |
|--------|---------------------|
| `data/skills/poe2_*.json` | `skillLinks` 英文名校驗、繁中顯示、輔助屬性／精魂計算 |
| `data/poe2_item_bases_tw.json` | `gear.basePool` 底材名、`requirement_level` |
| `data/poe2_modifiers_tw.json` | `gear.affixes.modFamily` → 當級 tier 推薦 |
| `data/areas.json` | 區域名基礎表；`extraHints.name` 必須對得上 |
| `Client.txt` | 角色等級、當前區域 — 決定 stage 與裝備 tier |

Build JSON **不** 複製上述大表內容，只引用其中的名稱與 family 識別碼。

---

## Overlay 卡片對照

選定 build 且進入遊戲區域後，卡片堆疊大致為：

```
Area（areas.json + extraHints）
  ↓
Equipment（gear + stage gearOverrides @ 當前等級）
  ↓
Skills（stages[].skillLinks @ 當前等級；可含 S1/S2）
  ↓
Passives（passivePoints；passives 列表通常為空）
  ↓
Transition（若尚有下一 stage：比較 skillLinks 差異）
  ↓
Collection（Must 收集任務等，來自 areas.json 獎勵 priority `M`）
```

Transition 卡片在 **最後一個 stage** 之後自動隱藏。

---

## 支援狀態總表

| 區塊 | 欄位 | 狀態 |
|------|------|------|
| 元資料 | `id`, `source`, … | 可寫；多數未在 UI 展示 |
| 裝備 | `gear[]` | **已支援** |
| 裝備 | `gear[].weaponSet`、`stages[].gearOverrides` | **已支援**（武器套裝） |
| 技能 | `stages[].skillLinks`（含 `weaponSet`）、`mainSkills` | **已支援** |
| 天賦 | `passivePoints` | **部分支援**（僅點數摘要） |
| 天賦 | `passives[]` | 結構支援，**內容未使用** |
| 轉換文案 | `stages[].transition`, `notes` | 預留，**UI 未顯示** |
| 區域 | `extraHints` | **已支援** |
| 區域 | `sections`, `maps`, `towns` | **已支援**（後端覆寫） |
| 被動樹節點 | — | **不支援** |

---

## 參考範例

| 檔案 | 說明 |
|------|------|
| [`ice-shot-snipe-ranger-leveling.json`](../data/build/ice-shot-snipe-ranger-leveling.json) | 單武器（弓）+ 字串 `skillLinks` |
| [`twister-huntress-leveling.json`](../data/build/twister-huntress-leveling.json) | 雙武器套裝 + `weaponSet` + `gearOverrides` |

### ice-shot-snipe-ranger-leveling

- 檔案：[`data/build/ice-shot-snipe-ranger-leveling.json`](../data/build/ice-shot-snipe-ranger-leveling.json)
- 出處：[Mobalytics — Ice Shot Snipe Ranger Leveling](https://mobalytics.gg/poe-2/builds/ice-shot-snipe-ranger-leveling)

該檔展示了：

- 三階段 `stages`（1–30、31 轉換、31–58）；
- 弓系 `gear` 底材池與傷害向詞綴；
- 31 級後與 Mobalytics Skill Planner **幾乎一致** 的技能連結；
- 1–30 階段為 **簡化核心配置**（非網頁 Level 30 的完整八連結快照）；
- `passives` 留空；`extraHints` 預設 `[]`，使用者手動擴充。

### twister-huntress-leveling

- 檔案：[`data/build/twister-huntress-leveling.json`](../data/build/twister-huntress-leveling.json)
- 出處：[Mobalytics — Twister Huntress Levelling](https://mobalytics.gg/poe-2/builds/twister-huntress-levelling)

該檔展示了：

- 三階段（1–14、15–28、29–58+），Mobalytics 各 level tab 技能表；
- **雙武器套裝**：`skillLinks` 物件 + `weaponSet`；15 級起 `Malice`（set1）；
- Act2+ `gearOverrides`：長矛 S1/S2 + 權杖 S1；根 `gear` 為 Act1 簡化長矛 + 飾品；
- 女獵手／遊俠通用開荒，`ascendancies: []`；`extraHints: []`。

---

## 編碼與格式

與專案其他 JSON 相同：**UTF-8 無 BOM**、LF 換行。含中文的區域名、底材名請與遊戲 Client 及 `data/` 內既有檔案 **逐字一致**，否則匹配會失敗。

詳見 [ENCODING.md](./ENCODING.md)。
