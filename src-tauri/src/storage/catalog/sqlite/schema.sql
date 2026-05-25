-- Catalog DB schema v5 (normalized gems / item bases / modifiers + stable-id areas).
-- Area names MUST match Client.txt UTF-8 bytes (see docs/ENCODING.md).
-- Human-readable doc: docs/CATALOG_DB_SCHEMA.md

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_version (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    version INTEGER NOT NULL
);

INSERT OR IGNORE INTO schema_version (id, version) VALUES (1, 5);

CREATE TABLE IF NOT EXISTS catalog_imports (
    resource TEXT PRIMARY KEY,
    source_mtime INTEGER NOT NULL,
    row_count INTEGER NOT NULL DEFAULT 0
);

-- ── Areas legacy (schema 1.0 runtime does not read these tables) ────────────

CREATE TABLE IF NOT EXISTS area_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS area_towns (
    name TEXT PRIMARY KEY,
    section_id INTEGER NOT NULL UNIQUE REFERENCES area_sections (id) ON DELETE CASCADE,
    default_hint TEXT NOT NULL DEFAULT '',
    season_reward TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS area_maps (
    name TEXT PRIMARY KEY,
    section_id INTEGER NOT NULL REFERENCES area_sections (id) ON DELETE CASCADE,
    town_name TEXT NOT NULL REFERENCES area_towns (name) ON DELETE CASCADE,
    hint TEXT NOT NULL DEFAULT '',
    town_hint TEXT NOT NULL DEFAULT '',
    season_reward TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS area_map_rewards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    map_name TEXT NOT NULL REFERENCES area_maps (name) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL,
    label TEXT NOT NULL,
    text TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT '',
    UNIQUE (map_name, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_area_maps_section ON area_maps (section_id);
CREATE INDEX IF NOT EXISTS idx_area_maps_town ON area_maps (town_name);
CREATE INDEX IF NOT EXISTS idx_area_map_rewards_map ON area_map_rewards (map_name);

-- ── Areas 1.0 (stable ids + localized text) ────────────────────────────────

CREATE TABLE IF NOT EXISTS catalog_area_sections (
    section_id TEXT PRIMARY KEY,
    sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_area_entries (
    area_id TEXT PRIMARY KEY,
    section_id TEXT NOT NULL REFERENCES catalog_area_sections (section_id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('town', 'map')),
    sort_order INTEGER NOT NULL,
    town_id TEXT NOT NULL DEFAULT '',
    pending INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS catalog_area_rewards (
    area_id TEXT NOT NULL REFERENCES catalog_area_entries (area_id) ON DELETE CASCADE,
    reward_id TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    priority TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (area_id, sort_order)
);

CREATE INDEX IF NOT EXISTS idx_catalog_area_entries_section
    ON catalog_area_entries (section_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_catalog_area_entries_kind
    ON catalog_area_entries (kind);
CREATE INDEX IF NOT EXISTS idx_catalog_area_rewards_area
    ON catalog_area_rewards (area_id, sort_order);

-- ── Gems (Catalog Dev pipeline) ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS gems (
    resource TEXT NOT NULL,
    slug TEXT NOT NULL,
    gem_class TEXT NOT NULL DEFAULT '',
    source_page TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL DEFAULT '',
    cut_level INTEGER,
    raw_tags TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    support_requirement_text TEXT NOT NULL DEFAULT '',
    support_required_strength INTEGER NOT NULL DEFAULT 0,
    support_required_dexterity INTEGER NOT NULL DEFAULT 0,
    support_required_intelligence INTEGER NOT NULL DEFAULT 0,
    reservation_text TEXT NOT NULL DEFAULT '',
    reservation_spirit INTEGER NOT NULL DEFAULT 0,
    extra_reservation_text TEXT NOT NULL DEFAULT '',
    extra_reservation_spirit INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (resource, slug)
);

CREATE INDEX IF NOT EXISTS idx_gems_resource ON gems (resource);

-- ── Item bases (Catalog Dev pipeline) ───────────────────────────────────────

CREATE TABLE IF NOT EXISTS item_bases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    group_name TEXT NOT NULL,
    category TEXT NOT NULL,
    category_norm TEXT NOT NULL,
    category_root TEXT NOT NULL,
    category_slug TEXT NOT NULL DEFAULT '',
    attribute_category TEXT NOT NULL DEFAULT '',
    attribute_category_norm TEXT NOT NULL DEFAULT '',
    attribute_category_root TEXT NOT NULL DEFAULT '',
    attribute_code TEXT NOT NULL DEFAULT '',
    requirement_level INTEGER NOT NULL DEFAULT 0,
    requirement_strength INTEGER NOT NULL DEFAULT 0,
    requirement_dexterity INTEGER NOT NULL DEFAULT 0,
    requirement_intelligence INTEGER NOT NULL DEFAULT 0,
    item_slug TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_item_bases_name_group ON item_bases (name, group_name, category);
CREATE INDEX IF NOT EXISTS idx_item_bases_group_root ON item_bases (group_name, category_root);
CREATE INDEX IF NOT EXISTS idx_item_bases_group_norm ON item_bases (group_name, category_norm);
CREATE INDEX IF NOT EXISTS idx_item_bases_group_level ON item_bases (group_name, requirement_level);

-- ── Modifiers (Catalog Dev pipeline) ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS modifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_name TEXT NOT NULL,
    category TEXT NOT NULL,
    category_norm TEXT NOT NULL,
    category_root TEXT NOT NULL,
    category_slug TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL,
    source_title TEXT NOT NULL DEFAULT '',
    generation_type TEXT NOT NULL,
    generation_type_id TEXT NOT NULL DEFAULT '',
    tier TEXT NOT NULL DEFAULT '',
    tier_number INTEGER NOT NULL,
    requirement_level INTEGER NOT NULL DEFAULT 0,
    name TEXT NOT NULL DEFAULT '',
    mod_text TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    mod_families TEXT NOT NULL DEFAULT '',
    spawn_no TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS modifier_families (
    modifier_id INTEGER NOT NULL REFERENCES modifiers (id) ON DELETE CASCADE,
    family TEXT NOT NULL,
    PRIMARY KEY (modifier_id, family)
);

CREATE INDEX IF NOT EXISTS idx_modifiers_lookup
    ON modifiers (group_name, source_type, generation_type, requirement_level);
CREATE INDEX IF NOT EXISTS idx_modifiers_group_root
    ON modifiers (group_name, category_root, generation_type, tier_number);
CREATE INDEX IF NOT EXISTS idx_modifier_families_family ON modifier_families (family);

-- ── Reminders (flask_reminders.json, gem_reminders.json) ─────────────────────

CREATE TABLE IF NOT EXISTS reminder_sources (
    resource TEXT PRIMARY KEY,
    source_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS flask_reminders (
    level INTEGER PRIMARY KEY,
    life_flask TEXT NOT NULL,
    mana_flask TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS gem_reminders (
    req_level INTEGER PRIMARY KEY,
    skill_level INTEGER NOT NULL,
    message TEXT NOT NULL
);

-- ── Localized catalog text (import schemaVersion 3 staging) ─────────────────

CREATE TABLE IF NOT EXISTS catalog_localized_text (
    resource TEXT NOT NULL,
    record_key TEXT NOT NULL,
    field TEXT NOT NULL,
    locale TEXT NOT NULL,
    value TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (resource, record_key, field, locale)
);

CREATE INDEX IF NOT EXISTS idx_catalog_localized_resource
    ON catalog_localized_text (resource);
