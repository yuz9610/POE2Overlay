# 任務

將下方的《流亡黯道 2》BD 攻略整理為 **一份 JSON 文件**。

此 JSON 為 **草稿**，會由人工校對後再使用。請從攻略中提取結構與原文用詞。

規則：

- 主回覆只輸出 **合法 JSON**。
- `"schemaVersion"` 固定為 `"draft-1"`。
- 技能名、裝備名、職業名 **保持與攻略相同的語言**。
- 不要編造遊戲詞綴。
- `stages[]` 的 `passives` 暫不支援，保持為 `[]`（亦可省略該鍵）。
- `skillLinks` 中出現的每個主技能，預設都應寫入 `mainSkills`；僅當攻略明確寫「不要升級／不點」該技能時才省略。

# 頁面雜訊（Mobalytics / Maxroll / 騰訊文檔等）

從網頁複製的攻略常帶 JSON-LD、Markdown 連結或 URL 編碼。

- `source.url`：**只填裸 URL**（如 `https://mobalytics.gg/...`），不要 `[文字](url)`、不要開頭 `[`、不要 `%22` 亂碼。
- `overview` / `name` / `source.site` / `source.author`：只寫**人類可讀純文字**，不要 Markdown 連結、不要嵌入 JSON。
- 若頁面僅為互動式 planner、無文字攻略，在 `draft.notes` 說明，並盡量簡化 `stages`。

# JSON 結構

頂層必填鍵：`schemaVersion`、`id`、`name`、`gameVersion`、`language`、`source`（含 `site`、`author`、`url`、`updatedAt`）、`character`（含 `classes`、`ascendancies`）、`tags`、`overview`、`draft`（含 `createdAt`、`promptVersion`、`status`、`notes`）、`stages`。

- `id`：英文 kebab-case
- `language`：攻略原文語言，`zh-CN`、`zh-TW`、`en` 或 `mixed`
- `draft.createdAt`：當天 `YYYY-MM-DD`
- `draft.promptVersion`：`"1"`
- `draft.status`：`"raw"`
- `draft.notes`：`""`（需記錄匯入限制時填寫）

每個 `stages[]` 必填：`id`、`label`、`levelRange`（`[最低, 最高]`）、`skillLinks`、`mainSkills`、`gear`、`notes`（無內容時 `[]`）。

- `skillLinks`：`[{ "text": "主技能 - 輔助 - …", "weaponSet?": "set1"|"set2" }]`，寶石用 `" - "` 連接
- `mainSkills`：本階段應升級的主技能（預設包含各 `skillLinks` 的主技能；攻略明確說不升級的技能除外），按優先順序
- `notes`：本階段玩法提示（字串陣列）
- 裝備：`{ "id", "slot", "label", "category?", "bases", "affixes", "weaponSet?" }`
- **雙武器組**：攻略有 Set1 / Set2 時，主手、副手、箭袋等**各寫一條** `gear[]`，並設 `gear[].weaponSet` 與對應 `skillLinks[].weaponSet` 一致。
- **`slot: "weapon"` 必須填 `category`**：如 `"矛"` / `"弓"` / `"法杖"` 等。
- **所有**攻略明確提及需要特定底材或詞綴的槽位都要寫。
- 與上一階段裝備相同：`"gearSameAsPrevious": true` 且 `"gear": []`

## 裝備欄位說明

### `gear[].category`（武器必填）

物品大類，如 `"弓"`、`"矛"`、`"圓盾"`、`"身甲"` 等；填錯語言沒關係，轉換時會模糊匹配。

### `affixes[].upgradeTarget`（選填）

僅當攻略**明確**寫「找到帶這條詞綴就換」時填 `true`；每件裝備最多一條；不要預設每條詞綴都標。

### Mobalytics 勾選框縮寫（可原樣寫入 `affixes[].label`）

Mobalytics 裝備規劃器常用短 label。可**原樣**寫入；轉換後在 BD Manager 顯示為 **`[PSEUDO]`** 詞綴（可編輯、可保存到 1.0）：

| 縮寫 | 語意（之後在 BD Manager 選其一） |
|------|----------------------------------|
| `Life` / `生命` | 直接匹配 catalog **+# 最大生命**（生命再生降權，不產生 `[PSEUDO]`） |
| `Evasion` / `閃避` | +# 閃避 或 #% 提高閃避（`[PSEUDO]`） |
| `Armour` / `Armor` / `護甲` | +# 護甲 或 #% 提高護甲（`[PSEUDO]`） |
| `Energy Shield` / `能量護盾` | +# 最大能量護盾 或 #% 提高能量護盾（`[PSEUDO]`） |
| `Resistances` / `Resists` / `Resist` / `Resistance` / `抗性` | +# 火/冰/雷/混沌抗性（或全元素抗性）（`[PSEUDO]`） |
| `Adds # to # Elemental Damage` / `元素傷害` | 增加 # 冰冷/火焰/閃電傷害（`[PSEUDO]`）；若寫 `Flat damage` / `Flat dmg`，轉換會同時產生 `[PSEUDO] Elemental Damage` + `[Normal Prefix] Adds # to # Physical Damage` |

也接受 `[]Adds # to # Elemental Damage`（去掉 `[]` 即可）。

# 示例

{"schemaVersion":"draft-1","id":"example-huntress","name":"示例 女獵手 開荒","gameVersion":"0.5","language":"zh-TW","source":{"site":"","author":"","url":"https://example.com/build","updatedAt":""},"character":{"classes":["女獵手"],"ascendancies":[]},"tags":["開荒"],"overview":"摘要。","draft":{"createdAt":"2026-05-26","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-14","label":"第一章","levelRange":[1,14],"skillLinks":[{"text":"旋風斬 - 怒火","weaponSet":"set1"},{"text":"龍捲風 - 撤退","weaponSet":"set2"}],"mainSkills":["龍捲風","旋風斬"],"gear":[{"id":"spear-set1","slot":"weapon","label":"矛","category":"矛","weaponSet":"set1","bases":[],"affixes":[{"label":"攻擊速度","upgradeTarget":true}]}],"notes":[]}]}

# 攻略全文

{{在此貼上攻略}}
