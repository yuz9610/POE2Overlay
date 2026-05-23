# 任務

將下方的《流亡黯道 2》BD 攻略整理為 **一份 JSON 文件**。

此 JSON 為 **草稿**，會由人工校對後再使用。請從攻略中提取結構與原文用詞；不要對照遊戲資料庫規範化名稱。

規則：

- 主回覆只輸出 **合法 JSON**。
- `"schemaVersion"` 固定為 `"draft-1"`。
- 技能名、裝備名、職業名 **保持與攻略相同的語言**；攻略未翻譯時不要自行翻譯。
- 不要編造英文 slug、詞綴 ID 或 catalog 鍵。
- `"extraHints"` 必須為 `[]`。

# JSON 結構

頂層必填鍵：`schemaVersion`、`id`、`name`、`gameVersion`、`language`、`source`（含 `site`、`author`、`url`、`updatedAt`）、`character`（含 `classes`、`ascendancies`）、`tags`、`overview`、`draft`（含 `createdAt`、`promptVersion`、`status`、`notes`）、`stages`、`extraHints`。

- `id`：英文 kebab-case
- `language`：攻略原文語言，`zh-CN`、`zh-TW`、`en` 或 `mixed`
- `draft.createdAt`：當天 `YYYY-MM-DD`
- `draft.promptVersion`：`"1"`
- `draft.status`：`"raw"`
- `draft.notes`：`""`

每個 `stages[]` 必填：`id`、`label`、`levelRange`（`[最低, 最高]`）、`skillLinks`、`mainSkills`、`gear`、`passives`、`transition`、`notes`（後三者為 `[]`）。

- `skillLinks`：`[{ "text": "主技能 - 輔助 - …", "weaponSet?": "set1"|"set2" }]`，寶石用 `" - "` 連接
- `mainSkills`：本階段值得升級的主技能，按優先順序
- 裝備：`{ "id", "slot", "label", "bases", "affixes" }`；只寫非生存向槽位（武器、箭袋、鞋、手套、戒指、項鍊）
- 與上一階段裝備相同：`"gearSameAsPrevious": true` 且 `"gear": []`

# 示例

{"schemaVersion":"draft-1","id":"example-ranger","name":"示例 遊俠 開荒","gameVersion":"0.4 TLotD","language":"zh-TW","source":{"site":"","author":"","url":"","updatedAt":""},"character":{"classes":["遊俠"],"ascendancies":[]},"tags":[],"overview":"摘要。","draft":{"createdAt":"2026-05-22","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-16","label":"1-16","levelRange":[1,16],"skillLinks":[{"text":"冰箭 - 元素武裝"}],"mainSkills":["冰箭"],"gear":[],"passives":[],"transition":[],"notes":[]}],"extraHints":[]}

# 攻略全文

{{在此貼上攻略}}
