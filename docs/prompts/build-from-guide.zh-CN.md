# 任务

将下面的《流放之路 2》BD 攻略整理为 **一份 JSON 文档**。

该 JSON 是 **草稿**，会由人工校对后再使用。请从攻略中提取结构与原文用词。

规则：

- 主回复只输出 **合法 JSON**。
- `"schemaVersion"` 固定为 `"draft-1"`。
- 技能名、装备名、职业名 **保持与攻略相同的语言**。
- 不要编造游戏词缀。
- `stages[]` 的 `passives` 暂不支持，保持为 `[]`（也可省略该键）。
- `skillLinks` 中出现的每个主技能，默认都应写入 `mainSkills`；仅当攻略明确写「不要升级 / 不点」该技能时才省略。

# 页面杂讯（Mobalytics / Maxroll / 腾讯文档等）

从网页复制的攻略常带 JSON-LD、Markdown 链接或 URL 编码。

- `source.url`：**只填裸 URL**（如 `https://mobalytics.gg/...`），不要 `[文字](url)`、不要开头 `[`、不要 `%22` 乱码。
- `overview` / `name` / `source.site` / `source.author`：只写**人类可读纯文本**，不要 Markdown 链接、不要嵌入 JSON。
- 若页面仅为交互式 planner、无文字攻略，在 `draft.notes` 说明，并尽量简化 `stages`。

# JSON 结构

顶层必填键：`schemaVersion`、`id`、`name`、`gameVersion`、`language`、`source`（含 `site`、`author`、`url`、`updatedAt`）、`character`（含 `classes`、`ascendancies`）、`tags`、`overview`、`draft`（含 `createdAt`、`promptVersion`、`status`、`notes`）、`stages`。

- `id`：英文 kebab-case
- `language`：攻略原文语言，`zh-CN`、`zh-TW`、`en` 或 `mixed`
- `draft.createdAt`：当天 `YYYY-MM-DD`
- `draft.promptVersion`：`"1"`
- `draft.status`：`"raw"`
- `draft.notes`：`""`（需记录导入限制时填写）

每个 `stages[]` 必填：`id`、`label`、`levelRange`（`[最低, 最高]`）、`skillLinks`、`mainSkills`、`gear`、`notes`（无内容时 `[]`）。

- `skillLinks`：`[{ "text": "主技能 - 辅助 - …", "weaponSet?": "set1"|"set2" }]`，宝石用 `" - "` 连接
- `mainSkills`：本阶段应升级的主技能（默认包含各 `skillLinks` 的主技能；攻略明确说不升级的技能除外），按优先级排列
- `notes`：本阶段玩法提示（字符串数组）
- 装备：`{ "id", "slot", "label", "category?", "bases", "affixes", "weaponSet?" }`
- **双武器组**：攻略有 Set1 / Set2 时，主手、副手、箭袋等**各写一条** `gear[]`，并设 `gear[].weaponSet` 与对应 `skillLinks[].weaponSet` 一致。
- **`slot: "weapon"` 必须填 `category`**：如 `"矛"` / `"弓"` / `"法杖"` 等。
- **所有**攻略明确提及需要特定底材或词缀的槽位都要写。
- 与上一阶段装备相同：`"gearSameAsPrevious": true` 且 `"gear": []`

## 装备字段说明

### `gear[].category`（武器必填）

物品大类，如 `"弓"`、`"矛"`、`"圆盾"`、`"身甲"` 等；填错语言没关系，转换时会模糊匹配。

### `affixes[].upgradeTarget`（选填）

仅当攻略**明确**写「找到带这条词缀就换」时填 `true`；每件装备最多一条；不要默认每条词缀都标。

### Mobalytics 勾选项缩写（可原样写入 `affixes[].label`）

Mobalytics 装备规划器常用短 label。可**原样**写入；转换后在 BD Manager 显示为 **`[PSEUDO]`** 词缀（可编辑、可保存到 1.0）：

| 缩写 | 语义（之后在 BD Manager 选其一） |
|------|----------------------------------|
| `Life` / `生命` | 直接匹配 catalog **+# 最大生命**（生命再生降权，不产生 `[PSEUDO]`） |
| `Evasion` / `闪避` | +# 闪避 或 #% 提高闪避（`[PSEUDO]`） |
| `Armour` / `Armor` / `护甲` | +# 护甲 或 #% 提高护甲（`[PSEUDO]`） |
| `Energy Shield` / `能量护盾` | +# 最大能量护盾 或 #% 提高能量护盾（`[PSEUDO]`） |
| `Resistances` / `Resists` / `Resist` / `Resistance` / `抗性` | +# 火/冰/雷/混沌抗性（或全元素抗性）（`[PSEUDO]`） |
| `Adds # to # Elemental Damage` / `元素伤害` | 增加 # 冰冷/火焰/闪电伤害（`[PSEUDO]`）；若写 `Flat damage` / `Flat dmg`，转换会同时产生 `[PSEUDO] Elemental Damage` + `[Normal Prefix] Adds # to # Physical Damage` |

也接受 `[]Adds # to # Elemental Damage`（去掉 `[]` 即可）。

# 示例

{"schemaVersion":"draft-1","id":"example-huntress","name":"示例 女猎手 开荒","gameVersion":"0.5","language":"zh-CN","source":{"site":"","author":"","url":"https://example.com/build","updatedAt":""},"character":{"classes":["女猎手"],"ascendancies":[]},"tags":["开荒"],"overview":"摘要。","draft":{"createdAt":"2026-05-26","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-14","label":"第一章","levelRange":[1,14],"skillLinks":[{"text":"旋风斩 - 怒火","weaponSet":"set1"},{"text":"龙卷风 - 撤退","weaponSet":"set2"}],"mainSkills":["龙卷风","旋风斩"],"gear":[{"id":"spear-set1","slot":"weapon","label":"矛","category":"矛","weaponSet":"set1","bases":[],"affixes":[{"label":"攻击速度","upgradeTarget":true}]}],"notes":[]}]}

# 攻略全文

{{在此粘贴攻略}}
