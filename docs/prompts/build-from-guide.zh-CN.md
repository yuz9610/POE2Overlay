# 任务

将下面的《流放之路 2》BD 攻略整理为 **一份 JSON 文档**。

该 JSON 是 **草稿**，会由人工校对后再使用。请从攻略中提取结构与原文用词；不要对照游戏数据库规范化名称。

规则：

- 主回复只输出 **合法 JSON**。
- `"schemaVersion"` 固定为 `"draft-1"`。
- 技能名、装备名、职业名 **保持与攻略相同的语言**；攻略未翻译时不要自行翻译。
- 不要编造英文 slug、词缀 ID 或 catalog 键。
- `"extraHints"` 必须为 `[]`。

# JSON 结构

顶层必填键：`schemaVersion`、`id`、`name`、`gameVersion`、`language`、`source`（含 `site`、`author`、`url`、`updatedAt`）、`character`（含 `classes`、`ascendancies`）、`tags`、`overview`、`draft`（含 `createdAt`、`promptVersion`、`status`、`notes`）、`stages`、`extraHints`。

- `id`：英文 kebab-case
- `language`：攻略原文语言，`zh-CN`、`zh-TW`、`en` 或 `mixed`
- `draft.createdAt`：当天 `YYYY-MM-DD`
- `draft.promptVersion`：`"1"`
- `draft.status`：`"raw"`
- `draft.notes`：`""`

每个 `stages[]` 必填：`id`、`label`、`levelRange`（`[最低, 最高]`）、`skillLinks`、`mainSkills`、`gear`、`passives`、`transition`、`notes`（后三者为 `[]`）。

- `skillLinks`：`[{ "text": "主技能 - 辅助 - …", "weaponSet?": "set1"|"set2" }]`，宝石用 `" - "` 连接
- `mainSkills`：本阶段值得升级的主技能，按优先级
- 装备：`{ "id", "slot", "label", "bases", "affixes" }`；只写非生存向槽位（武器、箭袋、鞋、手套、戒指、项链）
- 与上一阶段装备相同：`"gearSameAsPrevious": true` 且 `"gear": []`

# 示例

{"schemaVersion":"draft-1","id":"example-ranger","name":"示例 游侠 开荒","gameVersion":"0.4 TLotD","language":"zh-CN","source":{"site":"","author":"","url":"","updatedAt":""},"character":{"classes":["游侠"],"ascendancies":[]},"tags":[],"overview":"摘要。","draft":{"createdAt":"2026-05-22","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-16","label":"1-16","levelRange":[1,16],"skillLinks":[{"text":"冰箭 - 元素武装"}],"mainSkills":["冰箭"],"gear":[],"passives":[],"transition":[],"notes":[]}],"extraHints":[]}

# 攻略全文

{{在此粘贴攻略}}
