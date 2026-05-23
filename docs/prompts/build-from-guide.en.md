# Task

Convert the Path of Exile 2 build guide below into **one JSON document**.

This JSON is a **draft** for human review. Extract structure and wording from the guide; do not normalize names against a game database.

Rules:

- Output **only valid JSON**.
- Use `"schemaVersion": "draft-1"`.
- Keep skill, item, and class names in the **same language(s) as the guide**; do not translate unless the guide does.
- Do not invent English slugs, mod IDs, or catalog keys.
- `"extraHints"` must be `[]`.

# JSON shape

Required top-level keys: `schemaVersion`, `id`, `name`, `gameVersion`, `language`, `source` (`site`, `author`, `url`, `updatedAt`), `character` (`classes`, `ascendancies`), `tags`, `overview`, `draft` (`createdAt`, `promptVersion`, `status`, `notes`), `stages`, `extraHints`.

- `id`: ASCII kebab-case
- `language`: guide language — `zh-CN`, `zh-TW`, `en`, or `mixed`
- `draft.createdAt`: today as `YYYY-MM-DD`
- `draft.promptVersion`: `"1"`
- `draft.status`: `"raw"`
- `draft.notes`: `""`

Each `stages[]` entry requires: `id`, `label`, `levelRange` (`[min, max]`), `skillLinks`, `mainSkills`, `gear`, `passives`, `transition`, `notes` (last three are `[]`).

- `skillLinks`: `[{ "text": "Skill - Support - …", "weaponSet?": "set1"|"set2" }]`, join gems with `" - "`
- `mainSkills`: active skills worth levelling in this stage, priority order
- Gear: `{ "id", "slot", "label", "bases", "affixes" }`; non-defensive slots only (weapons, quiver, boots, gloves, rings, amulet)
- Same gear as previous stage: `"gearSameAsPrevious": true` and `"gear": []`

# Example

{"schemaVersion":"draft-1","id":"example-ranger","name":"Example Ranger Levelling","gameVersion":"0.4 TLotD","language":"en","source":{"site":"","author":"","url":"","updatedAt":""},"character":{"classes":["Ranger"],"ascendancies":[]},"tags":[],"overview":"Brief summary.","draft":{"createdAt":"2026-05-22","promptVersion":"1","status":"raw","notes":""},"stages":[{"id":"level-1-16","label":"1-16","levelRange":[1,16],"skillLinks":[{"text":"Ice Shot - Elemental Armament I"}],"mainSkills":["Ice Shot"],"gear":[],"passives":[],"transition":[],"notes":[]}],"extraHints":[]}

# Build guide

{{paste guide here}}
