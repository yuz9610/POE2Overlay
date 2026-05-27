# Task

Convert the Path of Exile 2 build guide below into **one JSON document**.

This JSON is a **draft** for human review. Extract structure and wording from the guide; do not normalize names against a game database.

Rules:

- Output **only valid JSON**.
- Use `"schemaVersion": "draft-1"`.
- Keep skill, item, and class names in the **same language(s) as the guide**; do not translate unless the guide does.
- Do not invent English slugs, mod IDs, or catalog keys.
- `"extraHints"` must be `[]`.
- Do **not** include `passives` or `transition` in any stage (passives are unsupported; transition is generated at runtime).

# Page noise (Mobalytics / Maxroll / Tencent Docs)

Guides copied from web pages often include JSON-LD, Markdown links, or URL-encoded metadata.

- `source.url`: **bare URL only** (e.g. `https://mobalytics.gg/...`). No `[text](url)`, no leading `[`, no `%22` blobs.
- `overview` / `name` / `source.site` / `source.author`: **human-readable plain text only** — no Markdown link syntax, no embedded JSON, no URL escapes.
- If the page is only an interactive planner with no written guide text, set `draft.notes` to explain that and keep `stages` minimal.

# JSON shape

Required top-level keys: `schemaVersion`, `id`, `name`, `gameVersion`, `language`, `source` (`site`, `author`, `url`, `updatedAt`), `character` (`classes`, `ascendancies`), `tags`, `overview`, `draft` (`createdAt`, `promptVersion`, `status`, `notes`), `stages`, `extraHints`.

- `id`: ASCII kebab-case
- `language`: guide language — `zh-CN`, `zh-TW`, `en`, or `mixed`
- `draft.createdAt`: today as `YYYY-MM-DD`
- `draft.promptVersion`: `"1"`
- `draft.status`: `"raw"`
- `draft.notes`: `""` unless you need to record import limitations

Each `stages[]` entry requires: `id`, `label`, `levelRange` (`[min, max]`), `skillLinks`, `mainSkills`, `gear`, `notes` (`notes` is `[]` when empty).

- `skillLinks`: `[{ "text": "Skill - Support - …", "weaponSet?": "set1"|"set2" }]`, join gems with `" - "`
- `mainSkills`: active skills worth levelling in this stage, priority order
- `notes`: gameplay tips for this stage (strings); omit passives / ascendancy tree nodes here
- Gear: `{ "id", "slot", "label", "category?", "bases", "affixes", "weaponSet?" }`
- **Dual weapon sets**: if the guide uses Set 1 / Set 2, create **separate** `gear[]` rows per weapon and off-hand (spear + buckler on set1, bow + quiver on set2, etc.) and set `gear[].weaponSet` to match `skillLinks[].weaponSet`.
- **Weapons must have `category`**: e.g. `"Spear"`, `"Bow"`, `"Wand"`, `"Buckler"`, `"Quiver"`.
- Include **every** slot the guide explicitly mentions with specific bases or affixes.
- Same gear as previous stage: `"gearSameAsPrevious": true` and `"gear": []`

## Gear field details

### `gear[].category` (optional but required for `slot: "weapon"`)

Broad item type from the guide (`Bow`, `Spear`, `Buckler`, `Body Armour`, …). Wrong language is OK; conversion fuzzy-matches.

### `affixes[].source` (optional)

- Essence affix → `"essence"`
- Perfect essence → `"perfect_essence"`
- Normal → `"normal"` or omit

### `affixes[].upgradeTarget` (optional)

`true` only when the guide **explicitly** says to replace gear when you find this mod. At most one per gear item; do not mark every affix by default.

# Example (dual weapon set)

{"schemaVersion":"draft-1","id":"example-huntress","name":"Example Huntress Levelling","gameVersion":"0.5","language":"en","source":{"site":"Mobalytics","author":"","url":"https://example.com/build","updatedAt":""},"character":{"classes":["Huntress"],"ascendancies":["Amazon"]},"tags":["Levelling"],"overview":"Brief summary.","draft":{"createdAt":"2026-05-26","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-14","label":"Act 1","levelRange":[1,14],"skillLinks":[{"text":"Whirling Slash - Rage I","weaponSet":"set1"},{"text":"Twister - Retreat I","weaponSet":"set2"}],"mainSkills":["Twister","Whirling Slash"],"gear":[{"id":"spear-set1","slot":"weapon","label":"Spear","category":"Spear","weaponSet":"set1","bases":[],"affixes":[{"label":"Attacks per Second","upgradeTarget":true}]},{"id":"bow-set2","slot":"weapon","label":"Bow","category":"Bow","weaponSet":"set2","bases":[],"affixes":[{"label":"%IPD","upgradeTarget":true}]}],"notes":["Use Whirling Slash before Twister."]}],"extraHints":[]}

# Build guide

{{paste guide here}}
