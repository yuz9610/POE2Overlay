# Areas JSON 說明

> **文檔目的**：本文件是 `data/areas.json` 的 schema、欄位語意、執行期讀取規則與維護者寫入約定的單一真相來源。  
> **不負責**：`catalog.db` 表結構見 [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md)；匯入流程見 [CATALOG_SQLITE.md](./CATALOG_SQLITE.md)；BD 區域覆寫見 [BUILD_JSON.md](./BUILD_JSON.md)；玩家界面說明見 [USER_GUIDE.md](./USER_GUIDE.md)。

本文件說明 overlay **區域卡**、浮球換區提示、**收集卡** 所依賴的 areas catalog 資料。程式型別以 [`areas_model.rs`](../src-tauri/src/storage/catalog/areas_model.rs) 為準；**語意與顯示規則**以本文件與 [`area_hints.rs`](../src-tauri/src/area_hints.rs) 為準。

| 我要… | 讀哪裡 |
|--------|--------|
| 查欄位、reward 優先級、map／town 顯示規則 | 本文件 |
| 改區域提示文字 | 編輯 `data/areas.json`（見下方示例） |
| 改赛季奖励 | `maps[].rewards` 中 `label: "赛季奖励"` 的项 |
| 查 DB 表 | [CATALOG_DB_SCHEMA.md](./CATALOG_DB_SCHEMA.md) |
| BD 專屬區域覆寫 | [BUILD_JSON.md](./BUILD_JSON.md) |

---

## 檔案與執行期管線

```text
data/areasInfo_zh-TW.json ─► Catalog Dev 生成候選 catalog.db ─► 發布 data/catalog.db ─► area_hints.rs ─► 區域卡 / 收集卡
```

- **Git 維護的來源**：`data/areasInfo_zh-TW.json` 是 areas 結構基準；其他語系使用 `data/areasInfo_{locale}.json`。
- **執行期讀取**：Overlay 經 SQLite `read_areas_catalog()` 讀 `data/catalog.db`；勿假設 overlay 直接 parse JSON（dev 編輯工具只寫 JSON sidecar，不重建 runtime DB）。
- **區域名**：`town.name`、每個 `maps[].name` 須與 `Client.txt` `[SCENE] Set Source [區域名]` **UTF-8 位元組一致**（[ENCODING.md](./ENCODING.md)）。與 poe2db catalog 對齊時，以 Catalog Dev 資料管理 pipeline 產生的 stable area id 與 zh-TW displayName 為準；舊批量 normalize 腳本已移除。
- **忽略區域**：日誌中的 `(null)`、`(unknown)` 不觸發提示。

**Runtime 現行**：`data/catalog.db` schema 1.0 areas tables；`areasInfo_zh-TW.json` 是生成／發布 DB 的結構基準，不是 Overlay runtime 直接讀取來源。

**目標格式**：**areas info v2**（`schemaVersion: 2`）— 以 **poe2db catalog id** 為 stable identity；**每語系一檔** `data/areasInfo_{locale}.json`（現有 [`data/areasInfo_zh-TW.json`](../data/areasInfo_zh-TW.json)）；hint / reward 為 **plain string**（語系由檔名表示，無 `sourceLocale` envelope）。機器 schema 見 [`data/schemas/areasInfo.schema.json`](../data/schemas/areasInfo.schema.json)。概念契約見 [CATALOG_LOCALE_SCHEMA.md § Areas info](./CATALOG_LOCALE_SCHEMA.md#areas-info-per-locale)。**ad-hoc-010** 定案 id 欄位；**I030-04** 負責 loader。

---

## Areas info v2（per-locale file）

**檔名**：`data/areasInfo_{locale}.json`（例如 `areasInfo_zh-TW.json`）。未來 `areasInfo_zh-CN.json`、`areasInfo_en.json` 結構相同，僅字串內容不同。

**分工**：本檔只存 **catalog id** 與 **overlay 作者內容**（hint、townHint、rewards）。區域／章節的 **displayName**、**Client.txt lookup aliases** 由 **catalog**（poe2db → `catalog.db`）提供；loader 以 `id` join catalog 後再依 runtime locale 解析顯示名與日誌對表（I030-04）。

### Identity 規則

| 實體 | `id` 來源 | 範例 |
|------|-----------|------|
| Section | poe2db Act / Interlude 頁 slug | `Act_1`、`Interlude_Curse_of_Holten` |
| Town | poe2db 城鎮頁 slug | `Clearfell_Encampment` |
| Map | poe2db 地圖頁 slug | `The_Riverbank` |

- **`id` 不隨語言改變**；**不在本檔重複** catalog 內已有之 displayName / clientAliases。
- 未對上 catalog 時暫用 `_dev_pending:<slug>`，待人工改為正式 catalog id。

### Legacy v1 section 名稱 ↔ catalog section id

| v1 `sections[].name` | v2 `sections[].id` |
|----------------------|---------------------|
| `ACT1` | `Act_1` |
| `ACT2` | `Act_2` |
| `ACT3` | `Act_3` |
| `ACT4` | `Act_4` |
| `Interlude 1` | `Interlude_Curse_of_Holten` |
| `Interlude 2` | `Interlude_The_Stolen_Barya` |
| `Interlude 3` | `Interlude_Doryanis_Contingency` |

v1 的 `town.name` / `maps[].name` 僅用於 **migration 對表** catalog id；執行期以 **`id` + catalog** 解析 `Client.txt` 與 UI 顯示名。

### v2 頂層結構（示例）

```json
{
  "schemaVersion": 2,
  "locale": "zh-TW",
  "sections": [
    {
      "id": "Act_1",
      "order": 1,
      "town": {
        "id": "Clearfell_Encampment",
        "defaultHint": ""
      },
      "maps": [
        {
          "id": "The_Riverbank",
          "order": 1,
          "hint": "…",
          "townHint": "…",
          "rewards": [
            {
              "id": "season",
              "label": "赛季奖励",
              "text": "技能寶石 (lv9)",
              "priority": "",
              "tags": ["season"]
            }
          ]
        }
      ]
    }
  ]
}
```

### v2 欄位摘要

| 路徑 | 必填 | 說明 |
|------|------|------|
| `schemaVersion` | 是 | 固定 `2` |
| `locale` | 是 | 本檔字串語系，與檔名 `areasInfo_{locale}.json` 一致（如 `zh-TW`） |
| `sections[].id` | 是 | Catalog section slug |
| `sections[].order` | 是 | 排序 |
| `sections[].town.id` | 是 | 城鎮 catalog id |
| `sections[].maps[].id` | 是 | 地圖 catalog id；**全檔唯一** |
| `town.defaultHint` | 是 | 字串；可空 |
| `maps[].hint` / `townHint` | 是 | 字串；可空 |
| `rewards[].id` | 是 | 穩定 reward id（如 `season`、支線 key） |
| `rewards[].label` / `text` | 是 | 字串 |
| `rewards[].priority` | 是 | 同 v1：`""` / `Q` / `M` / `H` / `O` |

語系由 **`locale` 欄位**與檔名 `areasInfo_{locale}.json` 共同表示；**不含** LocalizedText `{ sourceLocale, values }` envelope。

v2 **不含** `displayName`、`clientAliases`（見 catalog）；**不含** 執行期 `taskId` / `completed`（仍由 profile / 收集系統注入）。

---

## v1 頂層結構（runtime 現行）

```json
{
  "sections": [
    {
      "name": "ACT1",
      "town": { "name": "皆伐營地", "defaultHint": "" },
      "maps": [
        {
          "name": "龍蜥濕地",
          "hint": "…",
          "townHint": "…",
          "rewards": [
            { "label": "赛季奖励", "text": "技能寶石 (lv9)", "priority": "" },
            { "label": "支線事件", "text": "技能寶石 (lv2)", "priority": "H" }
          ]
        }
      ]
    }
  ]
}
```

| 路徑 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `sections` | `array` | 是（可空陣列） | 劇情章節；順序影響匯入 `sort_order`，也影響 UI 章節標籤 |
| `sections[].name` | `string` | 是 | 章節 ID，如 `ACT1`；區域卡左側顯示為「第 N 章」等 |
| `sections[].town` | `object` | 是 | 該章 **唯一** 城鎮 |
| `sections[].maps` | `array` | 否（預設 `[]`） | 該章野外／副本地圖 |

### `town`（`TownEntry`）

| 欄位 | JSON 鍵 | 型別 | 說明 |
|------|---------|------|------|
| 城鎮區域名 | `name` | `string` | 須與日誌 `[SCENE]` 一致 |
| 進城預設提示 | `defaultHint` | `string` | 在城鎮且 **無**「上一張 map → 本 town」專用提示時顯示 |

### `maps[]`（`AreaEntry`）

| 欄位 | JSON 鍵 | 型別 | 說明 |
|------|---------|------|------|
| 地圖區域名 | `name` | `string` | 須與日誌 `[SCENE]` 一致；**全檔唯一**（重複名稱時 ACT 等先出現的 section 優先，`_DevPending` 重複列會被略過） |
| 地圖提示 | `hint` | `string` | 在 **該 map** 時顯示的第一段 catalog 提示 |
| 回城提示 | `townHint` | `string` | 自 **該 map 進入所屬 town** 時，在 **town** 上顯示的 catalog 提示 |
| 獎勵列表 | `rewards` | `array` | 見下方 `rewards[]`（含 **赛季奖励**） |

每個 map **隱式所屬** 其 section 的 `town.name`（匯入 DB 時寫入 `area_maps.town_name`）。JSON 中 **不需** 再寫 `town` 欄。

### `rewards[]`（`AreaMapReward`）

| 欄位 | JSON 鍵 | 型別 | 說明 |
|------|---------|------|------|
| 標籤 | `label` | `string` | 顯示為 `【label】`；亦用於 town 獎勵篩選（見下方） |
| 說明 | `text` | `string` | 獎勵內容 |
| 優先級 | `priority` | `string` | 預設 `""`；見下方優先級表 |

**赛季奖励**：每 map 至多一条，`label` 固定为 **`赛季奖励`**（旧 label `Season` 载入时会自动改名）。与 `priority` 后缀 `\|H` 等规则相同，可设 `M`/`Q`/`H`/`O`。

JSON **不含** `taskId`、`completed`；執行期由收集系統注入 `completed`（profile 狀態）。

---

## 執行期顯示規則（區域卡 catalog 部分）

以下只描述 **areas catalog** 的 hint／rewards；**不含** BD `extraHints`（build 覆寫，見 BUILD_JSON）。

程式以 **目前區域名** + **上一張 map 名**（profile `last_map`，僅在 town 語意下使用）決定顯示內容。

### 在 **map**（`maps` 中有此 name）

| 區域卡區塊 | 來源 |
|------------|------|
| 一般 hint | 本 map 的 `hint` |
| rewards | 本 map 的 `rewards` 中，**排除** label 符合「屬於所屬 town」的項目（见 town 標籤規則；**赛季奖励** 在 map 上显示） |

若 `hint`、非 town 的 `rewards` 皆空，且 `showWhenNoHint` 關閉，可能不顯示卡片；dev 模式下可見 placeholder 文案。

### 在 **town**（`town.name` 匹配）

| 區域卡區塊 | 來源 |
|------------|------|
| 一般 hint | 若存在 **上一張 map** 且該 map 的 `town` 欄（所屬 town）= 目前 town：**上一張 map** 的 `townHint`；否則 `town.defaultHint` |
| rewards | 若上一張 map 有效且所屬 town 匹配：**上一張 map** 的 `rewards` 中，label **符合本 town** 的項目（不含 **赛季奖励**） |

### 在 **hub map**（map 內含 `{section_town}-…` 類 town 標籤 reward，例如 `奧格姆村`）

自野外 map **P** 進入 hub **H** 時（非 `town.name`，但有 town 標籤 reward）：

| 區域卡區塊 | 來源 |
|------------|------|
| 一般 hint | 若 **P** 的 `townHint` 非空且 P 與 H 同屬同一 `section.town`：**P** 的 `townHint`（優先於 H 的 `hint`） |
| rewards | 仍為 H 的 **非 town** `rewards`（town 標籤項在 map 上隱藏） |

**維護含義**：「回城後看到的提示／獎勵」應寫在 **上一張野外 map** 的 `townHint` 與 **該 map 的 town 標籤 rewards**，而非寫在 town 的 `defaultHint`（除非沒有「從某 map 進城」的脈絡）。

### Town 標籤 reward 匹配規則

[`reward_label_matches_town`](../src-tauri/src/area_hints.rs) 判定 reward 是否「屬於 town、應在 map 上隱藏、在 town 上顯示」：

1. 去掉 label 外層 `「…」` 後與 town 名 **完全相同**；或
2. label 以 `{town}-` 開頭；或
3. label 以 `{town}(` 開頭。

示例（town = `皆伐營地`）：`皆伐營地-倫利`、`皆伐營地(…)`、`「皆伐營地」` 皆算 town 獎勵。

**建議**：回城相關 reward 的 `label` 使用 `{town名}-` 前綴或 town 全名，避免在 map 上重複顯示。

---

## `priority` 語意

| 值 | 含义 | UI |
|----|------|-----|
| `Q` | Quest／任务必做 | 区域卡醒目（浅蓝）；**不**进收集卡 |
| `M` | Must／全收集必做 | 区域卡高亮（红）；**收集卡**会列出（task id = hash(area + label)） |
| `H` | High | 区域卡较醒目 |
| `O` | Optional | 区域卡较弱提示 |
| `""` 或其他 | 一般 | 仍显示，但不进收集卡 |

收集卡 **只** 扫描 `maps[].rewards` 中 `priority` 为 **`M`** 的项（`Q` 不算全收集；与是否在 town 视图显示无关）。

---

## Build JSON 覆寫（疊加在 areas 之上）

載入 build 後，`area_hints.rs` 可 **疊加**（不修改 `areas.json` 檔案）：

| Build 鍵 | 效果 |
|----------|------|
| `sections` / `towns` / `maps`（alias `areas`） | 覆寫 hint、rewards、townHint、defaultHint |
| `extraHints[]` | BD 專用第二段提示（區域卡 **extraHint**） |

詳見 [BUILD_JSON.md § BuildOverride](./BUILD_JSON.md)。**areas.json 仍是 catalog 基底**；BD 覆寫僅影響目前 profile 綁定的 build。

---

## 維護與 dev 寫入約定（areas info v2）

以下供 **手動編輯** 與 **Overlay dev 區域卡編輯**（[ad-hoc-009](./sprints/Sprint%206/ad-hoc-009-overlay-dev-area-edit.md)、[ad-hoc-013](./sprints/Sprint%208/ad-hoc-013-component-feature-validation.md)）共用。Overlay dev edit 只在繁中 authoring path 寫 `data/areasInfo_zh-TW.json`；不重建、不發布 `data/catalog.db`，所以保存後不要求立即反映到 runtime 區域卡。

### 編輯目標對照

| 目前所在區域 | 編輯 UI 綁定的 JSON 位置 |
|--------------|---------------------------|
| Map `M` | `sections[*].maps[M].hint` + 該 entry 的 **非 town** rewards |
| Town `T`（上一張 map = `P`） | **`maps[P].townHint`**（hint 編輯）+ **`maps[P].rewards`** 中 **town 標籤** 項（rewards 編輯） |

**Town 模式示例**（town = `皆伐營地`，上一張 map = `泥沼陋居`）：

| 使用者在區域卡編輯 | 寫入 `areasInfo_zh-TW.json` |
|------------------|-------------------|
| hint 改為「對話倫利…」 | `maps["泥沼陋居"].townHint` = 該字串 |
| 新增 reward：label `NPC`、text `reward1` | `maps["泥沼陋居"].rewards` 新增 `{ "label": "皆伐營地-NPC", "text": "reward1", "priority": "…" }` |

Town 模式下 **hint 欄永遠對應上一張 map 的 `townHint`**，不寫 `town.defaultHint`。

### Town 模式 reward 的 label 正規化

在 **town** 編輯脈絡下新增或儲存 reward 時：

1. 若 label **已符合** [town 標籤匹配規則](#town-標籤-reward-匹配規則)（例如已是 `皆伐營地-NPC`），**原樣寫入**。
2. 否則在寫入前加上 **`{目前 town 名}-`** 前綴（例：UI 輸入 `NPC` → 持久化 `皆伐營地-NPC`）。
3. UI 可選擇對已帶前綴的 label **顯示短名**（如 `NPC`），但 **寫盤必須還原為帶 town 前綴的 label**，以便 map 上隱藏、town 上顯示。

Map 模式下新增 reward **不** 自動加 town 前綴（除非維護者手動輸入符合 town 規則的 label）。

### 寫入 `rewards` 時的合併

- **Map 模式**：以 UI 提交的非 town rewards **替換** map 上原非 town 項；**保留**原 entry 中 town 標籤 rewards 不變。
- **Town 模式**：以 UI 提交的 town rewards **替換** map 上原 town 項（label 已正規化，見上）；**保留**原非 town rewards 不變。

### 新建 map entry（catalog 中尚無此 name）

1. 在 `areas.json` 新增 `maps[]` entry：`name`、`hint`、`townHint`（可 `""`）、`rewards`（可 `[]`）。
2. **Section 歸屬**（優先序）：
   - 若執行期已知 `section`（如 `ACT1`）且存在對應 `sections[].name` → 插入該 section；
   - 否則 append 到 **`_DevPending`** section（若不存在則建立），`town.name = "待分配"`，`defaultHint = ""`。
3. 維護者應稍後將 entry **移到正確 ACT section** 並修正 `town` 歸屬。
4. 寫入後須 **re-import areas** 至 `catalog.db` 並 reload hints（dev IPC 負責）。

### Town 無上一張 map

無 `previous_map` 或上一張 map 不屬於目前 town 時：**不可** 以 town 模式寫入 `townHint`／town rewards；UI 應禁用或僅允許編輯 `defaultHint`（ad-hoc-009 **不包含** defaultHint 編輯，僅禁用）。

### 編碼與格式

- UTF-8 **無 BOM**、換行 **LF**（[ENCODING.md](./ENCODING.md)）。
- 建議 `serde_json` pretty-print（2 空格），與 repo 現有 `areas.json` 一致。

---

## 驗證（規劃）

| 層級 | 狀態 | 說明 |
|------|------|------|
| 結構 | 現行 | Rust `serde` 反序列化；缺欄位用 default |
| 語意 lint | **未實作** | 區名空、重複 map 名、priority 非法等 — 規劃併入 **I029** catalog 校驗或 **I011** |
| JSON Schema 檔 | **未實作** | 可後續從本文件生成 |

開發機手動檢查：

```pwsh
npm.cmd run check:encoding
npm.cmd run build
npm.cmd run tauri -- dev
# 進入遊戲區域，對照區域卡與 areas.json
```

---

## 與其他 item 的關係

| Item | 關係 |
|------|------|
| **I011** 區域資料 | 內容擴充；格式遵守本文件 |
| **I029** poe2db 流水線 | 抓取／清理後生成候選 DB，經 DB 對比與 Catalog Dev 編輯後發布；areas 校驗規則應引用本文件 |
| **I030** 多語言 | Catalog 多語 schema SOT 為 [CATALOG_LOCALE_SCHEMA.md](./CATALOG_LOCALE_SCHEMA.md)；本文件保留現行 v1 shape 與顯示語意 |
| **ad-hoc-009** | Dev inline 編輯寫回約定見上文「維護與 dev 寫入約定」 |

---

## 相關程式入口

| 模組 | 用途 |
|------|------|
| `storage/catalog/areas_model.rs` | JSON 型別 |
| `storage/catalog/areas_loader.rs` | 讀 `areas.json` |
| `storage/catalog/sqlite/mod.rs` | import → `catalog.db` |
| `area_hints.rs` | 執行期 hint／rewards／收集定義 |
| `watcher.rs` | `build_area_event`、previous map |
