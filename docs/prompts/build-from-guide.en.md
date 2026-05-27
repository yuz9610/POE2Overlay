# Task

Convert the Path of Exile 2 build guide below into **one JSON document**.

This JSON is a **draft** for human review. Extract structure and wording from the guide.

Rules:

- Output **only valid JSON**.
- Use `"schemaVersion": "draft-1"`.
- Keep skill, item, and class names in the **same language(s) as the guide**.
- Do not invent in-game affixes.
- `passives` in each `stages[]` entry is not supported; keep it as `[]` or omit the key.
- Every main skill that appears in `skillLinks` should be listed in `mainSkills` by default; omit a skill only when the guide explicitly says not to level it.

# Page noise (Mobalytics / Maxroll / Tencent Docs)

Guides copied from web pages often include JSON-LD, Markdown links, or URL-encoded metadata.

- `source.url`: **bare URL only** (e.g. `https://mobalytics.gg/...`). No `[text](url)`, no leading `[`, no `%22` blobs.
- `overview` / `name` / `source.site` / `source.author`: **human-readable plain text only** — no Markdown link syntax, no embedded JSON, no URL escapes.
- If the page is only an interactive planner with no written guide text, set `draft.notes` to explain that and keep `stages` minimal.

# JSON shape

Required top-level keys: `schemaVersion`, `id`, `name`, `gameVersion`, `language`, `source` (`site`, `author`, `url`, `updatedAt`), `character` (`classes`, `ascendancies`), `tags`, `overview`, `draft` (`createdAt`, `promptVersion`, `status`, `notes`), `stages`.

- `id`: ASCII kebab-case
- `language`: guide language — `zh-CN`, `zh-TW`, `en`, or `mixed`
- `draft.createdAt`: today as `YYYY-MM-DD`
- `draft.promptVersion`: `"1"`
- `draft.status`: `"raw"`
- `draft.notes`: `""` unless you need to record import limitations

Each `stages[]` entry requires: `id`, `label`, `levelRange` (`[min, max]`), `skillLinks`, `mainSkills`, `gear`, `notes` (`notes` is `[]` when empty).

- `skillLinks`: `[{ "text": "Skill - Support - …", "weaponSet?": "set1"|"set2" }]`, join gems with `" - "`
- `mainSkills`: active skills to level in this stage (by default include each link’s leading skill; skip only when the guide says not to level that skill), priority order
- `notes`: gameplay tips for this stage (strings)
- Gear: `{ "id", "slot", "label", "category?", "bases", "affixes", "weaponSet?" }`
- **Dual weapon sets**: if the guide uses Set 1 / Set 2, create **separate** `gear[]` rows per weapon and off-hand (spear + buckler on set1, bow + quiver on set2, etc.) and set `gear[].weaponSet` to match `skillLinks[].weaponSet`.
- **Weapons must have `category`**: e.g. `"Spear"`, `"Bow"`, `"Wand"`, `"Buckler"`, `"Quiver"`.
- Include **every** slot the guide explicitly mentions with specific bases or affixes.
- Same gear as previous stage: `"gearSameAsPrevious": true` and `"gear": []`

## Gear field details

### `gear[].category` (optional but required for `slot: "weapon"`)

Broad item type from the guide (`Bow`, `Spear`, `Buckler`, `Body Armour`, …). Wrong language is OK; conversion fuzzy-matches.

### `affixes[].upgradeTarget` (optional)

`true` only when the guide **explicitly** says to replace gear when you find this mod. At most one per gear item; do not mark every affix by default.

### Mobalytics checkbox shorthands (optional `label` values)

Mobalytics gear planners often use short checkbox labels. You may use these **verbatim** in `affixes[].label`; conversion turns them into **`[PSEUDO]`** affixes in BD Manager (editable and savable as 1.0):

| Shorthand | Meaning (pick one matching catalog affix later) |
|-----------|--------------------------------------------------|
| `Life` | Matched to catalog **+# to maximum Life** (life regeneration is deprioritized) |
| `Evasion` | +# to Evasion Rating or #% increased Evasion Rating |
| `Armour` / `Armor` | +# to Armour or #% increased Armour |
| `Energy Shield` | +# to maximum Energy Shield or #% increased Energy Shield |
| `Resistances` / `Resists` / `Resist` / `Resistance` | +# to Fire/Cold/Lightning/Chaos Resistance (or all-resist) |
| `Adds # to # Elemental Damage` | Adds # to Cold/Fire/Lightning Damage (`[PSEUDO]`). For `Flat damage` / `Flat dmg`, conversion emits both `[PSEUDO] Elemental Damage` and `[Normal Prefix] Adds # to # Physical Damage`. |

Also accepted: `[]Adds # to # Elemental Damage` (strip `[]`). Chinese equivalents such as `生命`, `闪避`, `护甲`, `能量护盾`, `抗性`, `元素伤害` are supported when `language` matches.

# Example (dual weapon set)

{"schemaVersion":"draft-1","id":"example-huntress","name":"Example Huntress Levelling","gameVersion":"0.5","language":"en","source":{"site":"Mobalytics","author":"","url":"https://example.com/build","updatedAt":""},"character":{"classes":["Huntress"],"ascendancies":["Amazon"]},"tags":["Levelling"],"overview":"Brief summary.","draft":{"createdAt":"2026-05-26","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-14","label":"Act 1","levelRange":[1,14],"skillLinks":[{"text":"Whirling Slash - Rage I","weaponSet":"set1"},{"text":"Twister - Retreat I","weaponSet":"set2"}],"mainSkills":["Twister","Whirling Slash"],"gear":[{"id":"spear-set1","slot":"weapon","label":"Spear","category":"Spear","weaponSet":"set1","bases":[],"affixes":[{"label":"Attacks per Second","upgradeTarget":true}]},{"id":"bow-set2","slot":"weapon","label":"Bow","category":"Bow","weaponSet":"set2","bases":[],"affixes":[{"label":"%IPD","upgradeTarget":true}]}],"notes":["Use Whirling Slash before Twister."]}]}

# Build guide

{{paste guide here}}
