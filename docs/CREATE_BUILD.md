# 用 AI 自建 Build JSON

> **文檔目的**：本文件說明如何把外部 BD 攻略或筆記轉成 overlay 可用的 build JSON，包含流程、AI prompt、校對與存檔方式。  
> **不負責**：schema 欄位定義與程式支援範圍以 [BUILD_JSON.md](./BUILD_JSON.md) 為準，本文件只引用與操作。

本文件說明如何從外部 BD 攻略（Mobalytics、影片逐字稿、個人筆記等）產出 overlay 可用的 `data/build/*.json`。

| 文件 | 用途 |
|------|------|
| **[BUILD_JSON.md](./BUILD_JSON.md)** | Schema、欄位語意、程式支援狀態、卡片對照（**單一真相來源**） |
| **本文件** | 工作流程、AI Prompt 模板、生成後校對、**不要**重複 schema 全文 |

---

## 這份 JSON 要解決什麼

Overlay **不會** 複製整份網頁攻略，只抽取遊戲中即時輔助所需的最小結構：

| 區塊 | Overlay 用途 |
|------|----------------|
| `gear[]` + `stages[].gearOverrides` | Equipment 卡片：依等級的底材／詞綴 tier（雙套裝 BD 用 override 換武器） |
| `stages[].skillLinks` | Skills 卡片：技能連結（繁中）+ 可選 **S1/S2** 套裝標籤 |
| `stages[].mainSkills` | 主技能加粗、Transition 卡片等級提示 |
| `stages` 相鄰差異 | Transition 卡片：下一階段新增寶石 |
| `extraHints` | Area 卡片第二段提示（**AI 生成時可留空 `[]`，由使用者手動填**） |

元資料（`name`、`source`、`overview` 等）建議一併填寫，方便日後維護；多數尚未在 UI 顯示。

---

## 建議流程

```mermaid
flowchart LR
  A[收集 BD 來源] --> B[準備 repo 參考檔]
  B --> C[貼上 Prompt 模板 + 來源內容]
  C --> D[AI 產出 build.json]
  D --> E[人工校對名稱與階段]
  E --> F[存入 data/build 並在 overlay 驗證]
```

1. **收集來源**：BD 網址、Mobalytics **各 level tab** 的技能表、裝備優先順序段落（地圖提醒可稍後自己填 `extraHints`）。
2. **準備參考檔**（見下一節）：範例 build、skills JSON、必要時 item bases／modifiers。
3. **選範例 BD**（見「範例怎麼選」）→ 貼 Prompt + 來源全文。
4. **校對輸出**：依「生成後檢查清單」。
5. **存檔並驗證** → 可选手動補 `extraHints`。

---

## 建議一併提供給 AI 的 repo 檔案

在 Cursor / ChatGPT / Claude 等工具中，**附加**（或 @ 引用）下列檔案，準確度會高很多：

| 檔案 | 用途 |
|------|------|
| [`data/build/ice-shot-snipe-ranger-leveling.json`](../data/build/ice-shot-snipe-ranger-leveling.json) | 單武器範例 |
| [`data/build/twister-huntress-leveling.json`](../data/build/twister-huntress-leveling.json) | 雙武器套裝 + `weaponSet` 範例 |
| [`data/skills/poe2_gems_tw.json`](../data/skills/poe2_gems_tw.json) 或各 `poe2_*_gems_tw.json` | 寶石 **英文 slug** ↔ 繁中名；`skillLinks` 必須命中此表 |
| [`data/poe2_item_bases_tw.json`](../data/poe2_item_bases_tw.json) | `gear.basePool` 底材 **繁中全名**、`group` / `category` |
| [`data/poe2_modifiers_tw.json`](../data/poe2_modifiers_tw.json) | `affixes[].modFamily` 對照 `mod_families` 欄位（檔案很大，可只搜尋相關 category） |
| [`docs/BUILD_JSON.md`](./BUILD_JSON.md) | Schema 與「已支援 / 預留」欄位 |

**不必**附加 `data/areas.json` 給 AI：`extraHints` 由使用者依本地 `areas.json` 與遊戲區域名自行補充。

若上下文長度不足，優先保留：**範例 build** + **skills JSON** + **BD 來源全文**；裝備詞綴可請 AI 先用範例中的 `modFamily` 慣例，你再人工對 poe2db。

### 範例怎麼選

| BD 類型 | 附加範例 | 關鍵欄位 |
|---------|----------|----------|
| 單武器（弓、法杖等） | `ice-shot-snipe-ranger-leveling.json` | 根 `gear[]` 含武器 + 箭袋；`skillLinks` 可用純字串 |
| 雙武器套裝（長矛女獵／遊俠等） | `twister-huntress-leveling.json` | `skillLinks` 物件 + `weaponSet`；第二 stage 起 `gearOverrides`（雙長矛 + Set1 權杖 + Malice） |

---

## 命名與格式要點（人工校對用）

完整欄位定義見 **[BUILD_JSON.md](./BUILD_JSON.md)**。AI 產出後最常出錯的幾點：

### 寶石名（`skillLinks` / `mainSkills`）

- 使用 **英文**，與 poe2db slug 一致：空格改底線，例如 `Ice Shot` → slug `Ice_Shot`。
- 羅馬數字等級保留在名稱中：`Elemental Armament II`（不是 `2` 或繁中「元素武裝 II」）。
- 一條連結：`主技能 - 輔助1 - 輔助2 - …`，以 `" - "`（空格-空格）分隔；可為 **字串**（舊格式）或 **物件** `{ "link": "...", "weaponSet": "set1"|"set2" }`（雙武器套裝 BD）。
- `weaponSet`：Mobalytics 等攻略標了 Set 1 / Set 2 的技能應填 `set1` / `set2`；Skills 卡片會顯示 **S1** / **S2** 標籤。無套裝綁定的精魂／印記等可省略。
- 單顆、無連結的寶石仍可用純字串，例如 `"Frost Bomb"`。
- **`mainSkills`**：只列該階段**值得持續升級**的主動技能，**越前越優先**；仍在 `skillLinks` 但只需 1 級／cut 級的（如 `Wind Dancer`）不要放進 `mainSkills`。

### 裝備（`gear[]` / `gearOverrides`）

- 建模 **所有非生存向** 槽位：主武器（或雙套裝長矛 + Set1 權杖）、鞋、手套、戒指、項鍊；**不要**填頭盔／胸甲／腰帶。
- **單武器 BD**（如弓）：根 `gear[]` 放一把武器 + 箭袋 + 飾品。
- **雙武器套裝 BD**：根 `gear[]` 放 Act1 簡化長矛 + 飾品；**第二 stage 起** `gearOverrides` 含 set1 長矛（攻速）、set2 長矛（物傷／投射物等級）、set1 權杖（16 級後 Malice）。
- `basePool` 繁中名須命中 `poe2_item_bases_tw.json`；飾品／權杖可 `[]`。
- `modFamily` 對照 `poe2_modifiers_tw.json`（別名見 BUILD_JSON § gear）。

### 等級階段（`stages[]`）

- `levelRange` 閉區間、依等級遞增；轉換日可用窄區間 `[L,L]`（見 BUILD_JSON）。
- `gearOverrides`：無雙套裝需求的 stage 填 `[]`；有 override 的 stage 會替換 Equipment 的武器部分。
- `passives` / `transition` / `notes`：可留空 `[]`（UI 多未使用）。

### 區域提示（`extraHints`）

**AI 一律輸出 `"extraHints": []`。** 存檔後若要地圖提醒，對照 `data/areas.json` 手動填寫（見 BUILD_JSON § extraHints）。

### 檔案格式

- UTF-8 **無 BOM**、換行 **LF**。
- 檔名建議 `<id>.json`，且 `"id"` 與檔名（不含副檔名）相同。

---

## AI Prompt 模板

複製以下整段到 AI 對話框，替換 `{{...}}` 占位符，並附加本節「建議一併提供給 AI 的 repo 檔案」。

```markdown
# 任務

你是 POE2 Area Overlay 的 build.json 編輯助手。請根據「使用者提供的 BD 資料」，產出**一份**可直接存入 `data/build/<id>.json` 的 JSON。

Overlay 用途：依 Client.txt 角色等級與區域，顯示裝備建議、技能連結、階段轉換、區域額外提示。  
**不要**輸出 Markdown 說明、不要包在 ```json 程式碼塊外再包一層——最終回覆應是**純 JSON**（若必須說明，放在 JSON 之後的短段落）。

# 權威 schema

請嚴格遵守 **docs/BUILD_JSON.md** 與附件範例（單武器 → ice-shot；雙套裝 → twister-huntress-leveling）。

頂層必填結構：

{
  "schemaVersion": 1,
  "id": "<英文 kebab-case，與檔名一致>",
  "name": "<繁中 BD 顯示名>",
  "gameVersion": "<例如 0.4 TLotD>",
  "language": "zh-TW",
  "source": { "site": "", "author": "", "url": "", "updatedAt": "YYYY-MM-DD" },
  "character": { "classes": ["<繁中職業，可多個>"], "ascendancies": [] },
  "tags": [],
  "overview": "<一兩句繁中摘要>",
  "gear": [ /* 見下方 gear 規則 */ ],
  "stages": [ /* 見下方 stages 規則 */ ],
  "extraHints": []
}

# gear[] 規則

建模**所有非生存向**槽位（鞋、手套、戒指、項鍊 + 武器）；不要填頭盔／胸甲／腰帶。
每個槽位物件：
- id: 唯一英文短 id（如 main-bow、spear-set1）
- slot: weapon | offhand | quiver | boots | gloves | ring | amulet 等
- label: 繁中槽位簡稱（雙套裝建議「長矛 S1」「權杖 S1」）
- weaponSet: 可選 "set1" | "set2"（雙武器套裝 BD）
- group, category: 必須與 poe2_item_bases_tw.json 一致
- basePool: 繁中底材名陣列；飾品 / 權杖可 []
- affixes: [{ "label", "modFamily", "generationType" }]

單武器 BD：根 gear[] 含武器 + 箭袋（若適用）+ 飾品。
雙武器套裝 BD：根 gear[] 放 Act1 簡化長矛 + 飾品；**第二 stage 起** gearOverrides 含 set1 長矛（攻速）、set2 長矛（物傷／點傷／投射物等級）、set1 權杖（Malice，16 級後）。

# stages[] 規則

每個 stage：
- skillLinks: 字串 **或** { "link": "<英文連結>", "weaponSet": "set1"|"set2" } 的陣列
  - 攻略標 Set 1/2 的技能必須填 weaponSet
  - 16 級後若用權杖 + Malice：在 skillLinks 加 { "link": "Malice", "weaponSet": "set1" }
- mainSkills: 英文主動技能，升級優先順序（不含 Whirling Slash 等只叠层不升的）
- gearOverrides: 第二 stage 起可放雙長矛 + set1 權杖（見 gear 規則）；第一 stage 可 []
- passives / transition / notes: []

# extraHints

**一律輸出空陣列 `"extraHints": []`。** 區域提醒由使用者依本地 areas.json 手動填寫，AI 不必生成。

# 驗證（輸出前自行檢查）

1. 每個 skillLinks / mainSkills 英文名：在附件 skills JSON 中，slug = 英文名空格改底線（如 Herald of Ice → Herald_of_Ice）
2. 每個 basePool 繁中名：存在於 poe2_item_bases_tw.json，且 group/category 匹配
3. 每個 modFamily：存在於 poe2_modifiers_tw.json 的 mod_families（或使用已知別名 ElementalDamage 等）
4. stages 的 levelRange 覆蓋 BD 涉及的等級段，且轉換點有對應 stage
5. JSON 合法、無 trailing comma、UTF-8 繁中不被轉成簡體

# 參考範例（結構與慣例）

請對照附件 ice-shot-snipe-ranger-leveling.json（單武器）或 twister-huntress-leveling.json（雙武器套裝 + weaponSet）。

# 使用者提供的 BD 資料

## 基本資訊
- 建議 id / 檔名：{{例如 lightning-rod-ranger-leveling}}
- 遊戲版本：{{例如 0.4 TLotD}}
- 職業：{{例如 女獵手 / 遊俠；升級 BD 可不填 ascendancies}}
- 來源 URL：{{可選}}
- 作者 / 更新日：{{可選}}

## BD 全文或結構化筆記
{{在此貼上 Mobalytics 各 level 技能、裝備段落、開荒路線、地圖提醒等}}

## 使用者額外要求（可選）
{{例如：只要 1-58 開荒；省略項鍊詞綴；某張圖要提醒拿寶石}}
```

---

## 生成後檢查清單

### AI 產出後（存檔前）

| 檢查項 | 如何驗證 | 常見錯誤 |
|--------|----------|----------|
| JSON 語法 | 編輯器或 `npm.cmd run check:encoding` | trailing comma、引號 |
| 寶石名 | 每個 `link` 英文在 skills JSON 有 slug | 繁中寫進 skillLinks、羅馬數字格式錯 |
| 底材名 | `basePool` 命中 `poe2_item_bases_tw.json` | 簡繁混用、group/category 不符 |
| 詞綴 | `modFamily` 在 modifiers 表存在 | 拼錯 family |
| 階段 | `levelRange` 覆蓋 BD 等級段、無矛盾重疊 | 轉換日未用 `[L,L]` |
| 雙套裝 | Set1/2 技能有 `weaponSet`；15+ 有 Malice + gearOverrides | 僅字串 link、缺權杖槽 |
| `extraHints` | 應為 `[]`（AI 不應填） | AI 臆造區域名 |

### 進 overlay 驗證

| 檢查項 | 預期 |
|--------|------|
| Build file 列表 | 新檔出現，id 與檔名一致 |
| Skills 卡片 | 寶石顯示**繁中**；雙套裝 BD 有 **S1/S2** |
| Equipment | 切換等級段時武器槽數量正確（override 生效） |
| Transition | 換 stage 時有新寶石提示 |

### 使用者後續（可選）

| 檢查項 | 說明 |
|--------|------|
| `extraHints` | 對照 `areas.json` 與 `Client.txt` 逐字填區域名 |
| 區域提示生效 | 進指定地圖時 Area 卡片第二段出現 hint |

---

## 存檔與啟用

1. 將 JSON 存為 `data/build/<id>.json`（與內 `"id"` 一致）。
2. 執行 `npm.cmd run check:encoding`（編碼與換行）。
3. 啟動 overlay → 設定 → **Build file** 選新檔（執行中修改 `data/build/` 會熱重載）。
4. 確認 `Client.txt` 路徑正確，進遊戲或 dev 模式查看卡片堆疊。

玩家向界面說明見 [USER_GUIDE.md](./USER_GUIDE.md)；欄位細節與「已支援 / 預留」見 [BUILD_JSON.md](./BUILD_JSON.md)。

---

## 不必指望 AI 一次生成的部分

| 欄位 | 說明 |
|------|------|
| `extraHints` | 留空，使用者手動維護 |
| `passives[]` | 天賦節點未支援，留空 |
| `transition` / `notes` | UI 未顯示，留空 |
| 被動樹匯出 | Mobalytics 截圖無法自動結構化 |
| 生存向裝備 | 頭盔／胸甲／腰帶等 intentionally 不建模 |

---

## 相關文件

| 文件 | 內容 |
|------|------|
| [BUILD_JSON.md](./BUILD_JSON.md) | Schema、程式支援狀態、卡片對照 |
| [ENCODING.md](./ENCODING.md) | UTF-8 / LF 規範 |
| [USER_GUIDE.md](./USER_GUIDE.md) | 設定面板與卡片含義 |
| [ice-shot-snipe-ranger-leveling.json](../data/build/ice-shot-snipe-ranger-leveling.json) | 單武器範例 |
| [twister-huntress-leveling.json](../data/build/twister-huntress-leveling.json) | 雙武器套裝範例 |
