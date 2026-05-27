use std::collections::{HashMap, HashSet};

use serde::Serialize;
use serde_json::Value;

use crate::storage::{
    areas_loader_locale, attribute_code_rank, base_category_slug, catalog_db,
    extract_attribute_code, read_areas_catalog, read_catalog_json, read_modifier_rows,
    templatize_mod_text, CatalogResource, ModifierRow,
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreasCatalogSummary {
    pub areas: Vec<AreaCatalogEntrySummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaCatalogEntrySummary {
    pub name: String,
    /// Stable area id (poe2db page slug). Used by Build JSON 1.0 `areaRef`.
    pub stable_id: String,
    pub section: String,
    pub section_order: usize,
    pub order: usize,
    pub is_town: bool,
    pub hint: String,
    pub town_hint: String,
    pub rewards: Vec<AreaCatalogRewardSummary>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaCatalogRewardSummary {
    pub label: String,
    pub text: String,
    pub priority: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierFamilyEntry {
    pub mod_family: String,
    pub label: String,
    pub generation_type: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GearCatalogSummary {
    pub slot_options: Vec<GearSlotOption>,
    pub categories: Vec<GearCategoryCatalog>,
}

/// One entry in the BD Manager gear "label" picker.
///
/// `category_slug` is the stable English key from poe2db (e.g. `Bows`,
/// `Body_Armours`, `Rings`). The UI persists this on `BuildGearPlan.categorySlug`
/// so the user's choice survives across locale switches and empty `baseRefs`.
/// `label` / `group` / `category` remain the **localized** display strings.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GearSlotOption {
    pub slot: String,
    pub label: String,
    pub group: String,
    pub category: String,
    pub category_slug: String,
}

/// Per-category gear data (bases + affixes) keyed by stable `category_slug`.
/// The localized `category` / `group` are kept for display only; UI lookups
/// should prefer `category_slug` so locale changes don't lose matches.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GearCategoryCatalog {
    pub category: String,
    pub group: String,
    pub category_slug: String,
    pub bases: Vec<GearBaseEntry>,
    pub affix_options: Vec<GearAffixOption>,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GearBaseEntry {
    /// Catalog `item_slug`, e.g. `Bows|Crude_Bow`.
    pub item_slug: String,
    /// Localized display name for the current catalog locale.
    pub name: String,
    /// Requirement level (0 if not provided).
    pub requirement_level: i64,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GearAffixOption {
    pub label: String,
    pub mod_family: String,
    pub generation_type: String,
    /// Stable English `source_type` from the catalog pipeline (`normal` /
    /// `essence` / `perfect_essence` / `desecrated`). Note: after
    /// source-priority dedup (P3, follow-up 7), the same `(base_slug,
    /// template, generation_type)` only surfaces with the **highest-priority
    /// source** available, so a `ColdDamage` template that exists in both
    /// `normal` and `essence` pools shows only as `normal`. Essence /
    /// perfect_essence rows are kept only when they have no `normal`
    /// equivalent (e.g. essence-exclusive templates).
    pub source_type: String,
    /// Templatized `mod_text` (numeric ranges + bare numbers collapsed to `#`)
    /// — the locale-stable "詞綴" identity used by BD Manager's affix picker
    /// (I032-04 follow-up 4). One option per `(base_category_slug,
    /// generation_type, template)` after source-priority dedup; same template
    /// across tiers (`mod_text` rolling different numbers) collapses to a
    /// single picker entry. Mirrors the Catalog Dev tree leaves emitted from
    /// `catalog_dev_browse`.
    pub template: String,
    /// **Display-only** attribute provenance (P3-ext, follow-up 7). Lists the
    /// `attribute_code` values (e.g. `["str", "str_dex", "str_int"]`) of the
    /// `Gloves_*` variants this template appears on. Empty means the
    /// template is **universal** — it appears on every BD-visible attribute
    /// variant of the base category and renders without an attribute tag.
    /// Order follows [`attribute_code_rank`] so the picker label reads
    /// `[基礎 後綴] [力, 力敏, 力智] +# 力量` in canonical str < dex < int
    /// ordering. Never written to `BuildGearAffix` — this field is purely
    /// to disambiguate picker entries that share the same `template`.
    pub attribute_codes: Vec<String>,
}

/// BD Manager visible modifier source-types, in display order.
/// `desecrated` (增幅) is intentionally excluded from this round of UI work;
/// it is filtered out of `GearAffixOption` and the Catalog Dev tree still
/// shows it because the dev browser is meant to surface every row.
pub(crate) const BD_MANAGER_MODIFIER_SOURCES: &[&str] = &["normal", "essence", "perfect_essence"];

/// Stable ordering for sorting `GearAffixOption`s by source-type.
fn modifier_source_order(source_type: &str) -> usize {
    BD_MANAGER_MODIFIER_SOURCES
        .iter()
        .position(|candidate| *candidate == source_type)
        .unwrap_or(usize::MAX)
}

/// Map a stable `category_slug` (poe2db page slug) to the BD Manager gear
/// `slot` identifiers. Returns multiple entries for categories that can occupy
/// more than one slot (e.g. one-hand weapons appear as both `weapon` and
/// `offhand`). Returns an empty vec for categories without a UI slot (e.g.
/// `Talismans`, which BD Manager doesn't surface yet).
///
/// **Why slug-only**: locale-dependent string matching (`"護甲"` vs `"护甲"`,
/// `"鞋子"` vs `"鞋子"`) used to drop entire armour types in zh-CN and never
/// covered `Body_Armours` / `Helmets`. The slug is locale-stable, so the same
/// table works for every locale.
fn slots_for_category_slug(category_slug: &str) -> Vec<&'static str> {
    const TWO_HAND_WEAPON_CATEGORIES: &[&str] = &[
        "Bows",
        "Crossbows",
        "Quarterstaves",
        "Staves",
        "Two_Hand_Axes",
        "Two_Hand_Maces",
        "Two_Hand_Swords",
    ];
    const ONE_HAND_WEAPON_CATEGORIES: &[&str] = &[
        "Claws",
        "Daggers",
        "Flails",
        "One_Hand_Axes",
        "One_Hand_Maces",
        "One_Hand_Swords",
        "Sceptres",
        "Spears",
        "Wands",
    ];
    const OFFHAND_CATEGORIES: &[&str] = &["Bucklers", "Foci", "Shields"];

    if TWO_HAND_WEAPON_CATEGORIES.contains(&category_slug) {
        return vec!["weapon"];
    }
    if ONE_HAND_WEAPON_CATEGORIES.contains(&category_slug) {
        return vec!["weapon", "offhand"];
    }
    if OFFHAND_CATEGORIES.contains(&category_slug) {
        return vec!["offhand"];
    }

    match category_slug {
        "Quivers" => vec!["quiver"],
        "Body_Armours" => vec!["body"],
        "Helmets" => vec!["helm"],
        "Boots" => vec!["boots"],
        "Gloves" => vec!["gloves"],
        "Rings" => vec!["ring"],
        "Amulets" => vec!["amulet"],
        "Belts" => vec!["belt"],
        _ => Vec::new(),
    }
}

fn slot_options_from_bases(bases: &[Value]) -> Vec<GearSlotOption> {
    let mut options = Vec::new();
    let mut seen = HashSet::new();

    for entry in bases {
        let group = entry
            .get("group")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let category = entry
            .get("category")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let category_slug = entry
            .get("category_slug")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if category_slug.is_empty() {
            continue;
        }
        for slot in slots_for_category_slug(category_slug) {
            let key = format!("{slot}\0{category_slug}");
            if seen.insert(key) {
                options.push(GearSlotOption {
                    slot: slot.to_string(),
                    label: category.to_string(),
                    group: group.to_string(),
                    category: category.to_string(),
                    category_slug: category_slug.to_string(),
                });
            }
        }
    }

    let has_accessory_data = options
        .iter()
        .any(|option| matches!(option.slot.as_str(), "ring" | "amulet" | "belt"));
    if !has_accessory_data {
        log::warn!(
            target: "shared-rust-catalog",
            "item_bases catalog has no accessory categories; ring/amulet/belt base picker will be empty"
        );
    }
    let has_body_armour = options.iter().any(|option| option.slot == "body");
    let has_helm = options.iter().any(|option| option.slot == "helm");
    if !has_body_armour || !has_helm {
        log::warn!(
            target: "shared-rust-catalog",
            "item_bases catalog missing body/helm slot (body={has_body_armour}, helm={has_helm}); BD Manager body/helm picker may be empty"
        );
    }

    options.sort_by(|left, right| {
        left.slot
            .cmp(&right.slot)
            .then(left.label.cmp(&right.label))
    });
    options
}

/// Group `item_bases` rows by stable `category_slug` (e.g. `Bows`).
fn bases_by_category_slug(bases: &[Value]) -> HashMap<String, Vec<GearBaseEntry>> {
    let mut map: HashMap<String, Vec<GearBaseEntry>> = HashMap::new();
    for entry in bases {
        let category_slug = entry
            .get("category_slug")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let name = entry
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let item_slug = entry
            .get("item_slug")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if category_slug.is_empty() || name.is_empty() || item_slug.is_empty() {
            continue;
        }
        let level = entry
            .get("requirement_level")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        map.entry(category_slug.to_string())
            .or_default()
            .push(GearBaseEntry {
                item_slug: item_slug.to_string(),
                name: name.to_string(),
                requirement_level: level,
            });
    }
    for entries in map.values_mut() {
        entries.sort_by(|left, right| {
            left.requirement_level
                .cmp(&right.requirement_level)
                .then(left.name.cmp(&right.name))
        });
    }
    map
}

/// Build BD-Manager-visible affix picker options from raw `modifiers` rows.
///
/// Aggregation pipeline (I032-04 follow-up 7):
///
/// 1. **Per-row bucket** — group all valid rows by
///    `(base_slug, source_type, generation_type, template)` and collect the
///    set of attribute_codes (`"str"`, `"str_dex"`, …, `""` for unsuffixed)
///    each bucket spans. `base_slug` is the attribute-stripped category slug
///    (`Body_Armours_str_dex` → `Body_Armours`) so all attribute variants
///    feed into one BD Manager category. `template` is the templatized
///    `mod_text` (numeric ranges collapsed to `#`) so different tiers
///    converge — see [`templatize_mod_text`].
///
/// 2. **Per-base attribute universe** — also track every attribute_code the
///    catalog actually uses for that base (across *all* rows, even ones we
///    later filter out). The universe drives the "universal" check in
///    step 4: a template is "universal" iff its attribute coverage equals
///    this universe.
///
/// 3. **Source-priority dedup (P3)** — collapse buckets by
///    `(base_slug, generation_type, template)` keeping only the
///    highest-priority `source_type` (`normal > essence > perfect_essence`).
///    This implements the user-requested behaviour
///    "[基礎 前綴] 中存在的，不在 [精髓 前綴] 中顯示". The dropped
///    buckets' attribute coverage is **not** merged into the winner —
///    each kept entry only reports the variants reachable via *its* source.
///
/// 4. **Attribute tagging (P3-ext)** — set `attribute_codes` to the bucket's
///    own attribute_codes, sorted via [`attribute_code_rank`] (str → dex →
///    int → str_dex → str_int → dex_int → str_dex_int). If the set already
///    equals the per-base universe (truly universal across every variant
///    the catalog tracks for that base), clear it so the UI omits the tag.
fn affix_options_by_category(modifiers: &[ModifierRow]) -> HashMap<String, Vec<GearAffixOption>> {
    /// Per-bucket aggregate carrying the representative `mod_family` (the
    /// first one seen — they should all match within a `(base_slug,
    /// source_type, generation_type, template)` bucket) and the set of
    /// attribute_codes this bucket spans.
    struct Bucket {
        mod_family: String,
        attribute_codes: HashSet<String>,
        /// Locale-resolved short label for UI (not the templatized identity key).
        display_label: String,
    }

    let total_rows = modifiers.len();
    let mut source_type_hist: HashMap<String, usize> = HashMap::new();
    let mut gen_id_hist: HashMap<String, usize> = HashMap::new();
    let mut skipped_empty_category_slug = 0usize;
    let mut skipped_empty_mod_family = 0usize;
    let mut skipped_unsupported_source = 0usize;
    let mut skipped_empty_template = 0usize;

    let bucket_key = |value: &str| -> String {
        if value.is_empty() {
            "<empty>".to_string()
        } else {
            value.to_string()
        }
    };

    // (base_slug, source_type, generation_type, template) → Bucket
    let mut buckets: HashMap<(String, String, String, String), Bucket> = HashMap::new();
    // base_slug → set of attribute_codes the catalog tracks (used for
    // universal-tag elision in step 4).
    let mut attr_universe: HashMap<String, HashSet<String>> = HashMap::new();

    for row in modifiers {
        let category_slug = row.category_slug.as_str();
        let mod_family = row.mod_families.trim();
        let source_type = row.source_type.trim();
        let gen_id_raw = row.generation_type_id.as_str();

        *source_type_hist.entry(bucket_key(source_type)).or_insert(0) += 1;
        *gen_id_hist.entry(bucket_key(gen_id_raw)).or_insert(0) += 1;

        if category_slug.is_empty() {
            skipped_empty_category_slug += 1;
            continue;
        }
        let base_slug = base_category_slug(category_slug).to_string();
        let attr_code = extract_attribute_code(category_slug).to_string();
        // Track attribute universe BEFORE source/template filtering so the
        // universal-check in step 4 uses the catalog-wide ground truth, not a
        // post-filter subset.
        attr_universe
            .entry(base_slug.clone())
            .or_default()
            .insert(attr_code.clone());

        if mod_family.is_empty() {
            skipped_empty_mod_family += 1;
            continue;
        }
        if !BD_MANAGER_MODIFIER_SOURCES.contains(&source_type) {
            skipped_unsupported_source += 1;
            continue;
        }
        // Use mod_text first; fall back to name (which already serves as the
        // legacy label fallback in `modifier_label_from_entry`); if even that
        // is empty, fall back to the mod_family so we never produce an empty
        // template — preserves the pre-refactor behaviour.
        let raw_text = if !row.mod_text.trim().is_empty() {
            row.mod_text.trim()
        } else if !row.name.trim().is_empty() {
            row.name.trim()
        } else {
            ""
        };
        let template = if raw_text.is_empty() {
            mod_family.to_string()
        } else {
            templatize_mod_text(raw_text)
        };
        if template.is_empty() {
            skipped_empty_template += 1;
            continue;
        }
        // generation_type_id is already normalized at read_modifier_rows
        // time; keep the field on ModifierRow as the canonical key here.
        let generation_type = row.generation_type_id.clone();

        let key = (
            base_slug,
            source_type.to_string(),
            generation_type,
            template,
        );
        let bucket = buckets.entry(key).or_insert_with(|| Bucket {
            mod_family: mod_family.to_string(),
            attribute_codes: HashSet::new(),
            display_label: modifier_label_from_row(row, mod_family),
        });
        bucket.attribute_codes.insert(attr_code);
    }

    log::debug!(
        target: "shared-rust-catalog",
        "affix_options summary total_rows={} skipped(empty_category_slug={}, empty_mod_family={}, unsupported_source={}, empty_template={}) buckets={}",
        total_rows,
        skipped_empty_category_slug,
        skipped_empty_mod_family,
        skipped_unsupported_source,
        skipped_empty_template,
        buckets.len(),
    );
    log::debug!(
        target: "shared-rust-catalog",
        "affix_options source_type histogram={:?} generation_type_id histogram={:?}",
        source_type_hist,
        gen_id_hist,
    );

    // Step 3: source-priority dedup keyed by (base_slug, generation_type,
    // template). Value tracks the chosen source_type alongside the bucket.
    type DedupKey = (String, String, String);
    type DedupValue = (String, Bucket);
    let mut deduped: HashMap<DedupKey, DedupValue> = HashMap::new();
    for ((base_slug, source_type, generation_type, template), bucket) in buckets {
        let key = (base_slug, generation_type, template);
        match deduped.get(&key) {
            Some((existing_source, _))
                if modifier_source_order(existing_source)
                    <= modifier_source_order(&source_type) =>
            {
                // Existing source has higher (or equal) priority; keep it.
            }
            _ => {
                deduped.insert(key, (source_type, bucket));
            }
        }
    }

    // Step 4: build GearAffixOption with attribute tagging.
    let mut result: HashMap<String, Vec<GearAffixOption>> = HashMap::new();
    for ((base_slug, generation_type, template), (source_type, bucket)) in deduped {
        let universe = attr_universe.get(&base_slug);
        let attribute_codes: Vec<String> = if universe
            .map(|u| u.len() <= 1 || &bucket.attribute_codes == u)
            .unwrap_or(true)
        {
            // Either the base has only one attribute slot (`Bows` →
            // universe = {""}; no need to label), or the bucket already
            // spans every variant the catalog tracks → universal.
            Vec::new()
        } else {
            let mut codes: Vec<String> = bucket.attribute_codes.into_iter().collect();
            codes.sort_by(|a, b| {
                attribute_code_rank(a)
                    .cmp(&attribute_code_rank(b))
                    .then(a.cmp(b))
            });
            codes
        };

        result.entry(base_slug).or_default().push(GearAffixOption {
            label: bucket.display_label,
            mod_family: bucket.mod_family,
            generation_type,
            source_type,
            template,
            attribute_codes,
        });
    }

    for options in result.values_mut() {
        options.sort_by(|left, right| {
            modifier_source_order(&left.source_type)
                .cmp(&modifier_source_order(&right.source_type))
                .then_with(|| left.generation_type.cmp(&right.generation_type))
                .then_with(|| left.label.cmp(&right.label))
        });
    }
    result
}

pub fn load_areas_catalog_summary() -> Result<AreasCatalogSummary, String> {
    // I030-04 Accept downgrade: per-invocation trace.
    log::trace!(
        target: "shared-rust-catalog",
        "load_areas_catalog_summary locale={}",
        areas_loader_locale()
    );
    let catalog = read_areas_catalog().map_err(|error| error.to_string())?;
    let mut areas = Vec::new();

    for (section_order, section) in catalog.book.sections.iter().enumerate() {
        areas.push(AreaCatalogEntrySummary {
            name: section.town.name.clone(),
            stable_id: section.town.stable_id.clone(),
            section: section.name.clone(),
            section_order,
            order: 0,
            is_town: true,
            hint: section.town.default_hint.clone(),
            town_hint: String::new(),
            rewards: Vec::new(),
        });
        for (map_index, map) in section.maps.iter().enumerate() {
            areas.push(AreaCatalogEntrySummary {
                name: map.name.clone(),
                stable_id: map.stable_id.clone(),
                section: section.name.clone(),
                section_order,
                order: map_index + 1,
                is_town: false,
                hint: map.hint.clone(),
                town_hint: map.town_hint.clone(),
                rewards: map
                    .rewards
                    .iter()
                    .map(|reward| AreaCatalogRewardSummary {
                        label: reward.label.clone(),
                        text: reward.text.clone(),
                        priority: reward.priority.clone(),
                    })
                    .collect(),
            });
        }
    }

    log::debug!(
        target: "shared-rust-catalog",
        "load_areas_catalog_summary ready areas={}",
        areas.len()
    );
    Ok(AreasCatalogSummary { areas })
}

/// Short display label for `ModifierRow`, used by `load_modifier_families`.
/// Mirrors the pre-refactor `modifier_label_from_entry` (mod_text → name →
/// mod_family fallback chain, ellipsized at 48 chars).
fn modifier_label_from_row(row: &ModifierRow, mod_family: &str) -> String {
    let text = if !row.mod_text.trim().is_empty() {
        row.mod_text.trim()
    } else if !row.name.trim().is_empty() {
        row.name.trim()
    } else {
        return mod_family.to_string();
    };
    if text.chars().count() > 48 {
        format!("{}…", text.chars().take(45).collect::<String>())
    } else {
        text.to_string()
    }
}

/// Open the shared catalog DB connection and load every modifier row.
/// Centralized so `load_modifier_families` and `load_gear_catalog` both go
/// through the same path. Maps `StorageError` to string for the Tauri layer.
fn load_modifier_rows_for_bd() -> Result<Vec<ModifierRow>, String> {
    let db = catalog_db();
    let conn = db.connection().map_err(|error| error.to_string())?;
    let locale = areas_loader_locale();
    read_modifier_rows(&conn, &locale).map_err(|error| error.to_string())
}

pub fn load_modifier_families() -> Result<Vec<ModifierFamilyEntry>, String> {
    log::trace!(
        target: "shared-rust-catalog",
        "load_modifier_families locale_runtime={}",
        areas_loader_locale()
    );
    let rows = load_modifier_rows_for_bd()?;

    let mut seen: HashMap<String, ModifierFamilyEntry> = HashMap::new();
    for row in &rows {
        let mod_family = row.mod_families.trim();
        if mod_family.is_empty() {
            continue;
        }
        // generation_type_id is already normalized via read_modifier_rows.
        let generation_type = row.generation_type_id.clone();
        let key = format!("{mod_family}\0{generation_type}");
        seen.entry(key).or_insert_with(|| ModifierFamilyEntry {
            mod_family: mod_family.to_string(),
            label: modifier_label_from_row(row, mod_family),
            generation_type,
        });
    }

    let mut families: Vec<ModifierFamilyEntry> = seen.into_values().collect();
    families.sort_by(|left, right| {
        left.mod_family
            .cmp(&right.mod_family)
            .then(left.generation_type.cmp(&right.generation_type))
    });
    log::debug!(
        target: "shared-rust-catalog",
        "load_modifier_families ready families={}",
        families.len()
    );
    Ok(families)
}

pub fn load_gear_catalog() -> Result<GearCatalogSummary, String> {
    // item_bases still uses the legacy JSON path (not yet migrated to
    // SQLite-typed rows for BD Manager). Modifiers go through the shared
    // ModifierRow pipeline, so labels honour the runtime locale.
    log::trace!(
        target: "shared-rust-catalog",
        "load_gear_catalog locale_runtime={}",
        areas_loader_locale()
    );
    let bases_raw: Value =
        read_catalog_json(CatalogResource::ItemBases).map_err(|error| error.to_string())?;
    let bases = bases_raw
        .as_array()
        .ok_or("item bases catalog is not an array")?;
    let modifier_rows = load_modifier_rows_for_bd()?;

    let slot_options = slot_options_from_bases(bases);
    let base_map = bases_by_category_slug(bases);
    // affix_map is keyed by attribute-stripped slug (e.g. `Body_Armours`).
    let affix_map = affix_options_by_category(&modifier_rows);

    let mut categories = Vec::new();
    let mut seen_slugs = HashSet::new();
    for option in &slot_options {
        if !seen_slugs.insert(option.category_slug.clone()) {
            continue;
        }
        let bases = base_map
            .get(&option.category_slug)
            .cloned()
            .unwrap_or_default();
        // item_bases slugs are bare (e.g. `Body_Armours`); modifiers carry
        // attribute suffixes (`Body_Armours_str_dex`). Strip before lookup so
        // a single localized category receives every attribute variant's affixes.
        let affix_lookup_key = base_category_slug(&option.category_slug);
        let affix_options = affix_map.get(affix_lookup_key).cloned().unwrap_or_default();
        categories.push(GearCategoryCatalog {
            category: option.category.clone(),
            group: option.group.clone(),
            category_slug: option.category_slug.clone(),
            bases,
            affix_options,
        });
    }

    log::debug!(
        target: "shared-rust-catalog",
        "load_gear_catalog ready slots={} categories={}",
        slot_options.len(),
        categories.len()
    );
    // Per-category breakdown (kept at debug post-I032-04 follow-up 7 since
    // the empty-picker regression that justified info-level is resolved;
    // raise back to info if the picker ever shows empty buckets again).
    for category in &categories {
        log::debug!(
            target: "shared-rust-catalog",
            "load_gear_catalog category category_slug={} group={:?} category={:?} bases={} affixes={}",
            category.category_slug,
            category.group,
            category.category,
            category.bases.len(),
            category.affix_options.len(),
        );
    }
    Ok(GearCatalogSummary {
        slot_options,
        categories,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// Construct a minimal `ModifierRow` for tests. Only the fields actually
    /// inspected by `affix_options_by_category` and `load_modifier_families`
    /// (category_slug, mod_families, generation_type_id, source_type,
    /// mod_text) are taken as parameters; the rest receive empty defaults.
    fn modifier_row(
        category_slug: &str,
        mod_families: &str,
        generation_type_id: &str,
        source_type: &str,
        mod_text: &str,
    ) -> ModifierRow {
        ModifierRow {
            category_slug: category_slug.to_string(),
            group_name: String::new(),
            category: String::new(),
            source_type: source_type.to_string(),
            source_title: String::new(),
            generation_type_id: generation_type_id.to_string(),
            generation_type: String::new(),
            tier: String::new(),
            tier_number: 0,
            requirement_level: 0,
            name: String::new(),
            mod_text: mod_text.to_string(),
            tags: String::new(),
            mod_families: mod_families.to_string(),
            spawn_no: String::new(),
            source: String::new(),
        }
    }

    fn sample_bases() -> Vec<Value> {
        vec![
            json!({
                "group": "雙手武器",
                "category": "弓",
                "category_slug": "Bows",
                "name": "粗劣弓",
                "item_slug": "Bows|Crude_Bow",
                "requirement_level": 1,
            }),
            json!({
                "group": "護甲",
                "category": "胸甲",
                "category_slug": "Body_Armours",
                "name": "粗布上衣",
                "item_slug": "Body_Armours|Simple_Robe",
                "requirement_level": 1,
            }),
            json!({
                "group": "護甲",
                "category": "頭盔",
                "category_slug": "Helmets",
                "name": "粗布帽",
                "item_slug": "Helmets|Simple_Hat",
                "requirement_level": 1,
            }),
            json!({
                "group": "護甲",
                "category": "鞋子",
                "category_slug": "Boots",
                "name": "粗布鞋",
                "item_slug": "Boots|Simple_Boots",
                "requirement_level": 1,
            }),
            json!({
                "group": "飾品",
                "category": "戒指",
                "category_slug": "Rings",
                "name": "鐵戒",
                "item_slug": "Rings|Iron_Ring",
                "requirement_level": 1,
            }),
        ]
    }

    fn sample_modifiers() -> Vec<ModifierRow> {
        vec![
            modifier_row(
                "Bows",
                "PhysicalDamage",
                "prefix",
                "normal",
                "+(10-20) to Physical Damage",
            ),
            modifier_row(
                "Body_Armours_str_dex",
                "LocalEnergyShield",
                "prefix",
                "normal",
                "+(50-100) to maximum Energy Shield",
            ),
            modifier_row(
                "Body_Armours_int",
                "AllResistances",
                "suffix",
                "normal",
                "+(5-10)% to all Resistances",
            ),
            modifier_row(
                "Helmets_str",
                "Life",
                "prefix",
                "normal",
                "+(20-40) to maximum Life",
            ),
            modifier_row(
                "Boots_str_dex",
                "MovementSpeed",
                "suffix",
                "normal",
                "(10-20)% increased Movement Speed",
            ),
            modifier_row(
                "Rings",
                "Mana",
                "prefix",
                "normal",
                "+(10-20) to maximum Mana",
            ),
        ]
    }

    fn sample_sceptre_modifiers() -> Vec<ModifierRow> {
        // I032-04 follow-up 7: ColdDamage in fixture now appears under three
        // source_types (normal / essence / desecrated). Post-dedup, only
        // `normal` survives because `desecrated` is filtered out (not in
        // BD_MANAGER_MODIFIER_SOURCES) and `essence` loses the priority
        // tiebreak — so the test assertions below expect ONE ColdDamage
        // option, not two like before. The essence row uses a different
        // mod_text so the template would differ if the dedup were template-
        // less; templatization collapses both to the same template since the
        // numeric ranges normalize away.
        vec![
            modifier_row(
                "Sceptres",
                "ColdDamage",
                "prefix",
                "normal",
                "Adds (1-2) to (3-4) Cold Damage",
            ),
            modifier_row(
                "Sceptres",
                "ColdDamage",
                "prefix",
                "essence",
                "Adds (5-7) to (9-12) Cold Damage",
            ),
            modifier_row(
                "Sceptres",
                "ColdDamage",
                "prefix",
                "desecrated",
                "Adds (5-7) to (9-12) Cold Damage",
            ),
            modifier_row(
                "Sceptres",
                "AuraEffect",
                "suffix",
                "perfect_essence",
                "(15-20)% increased Aura Effect",
            ),
        ]
    }

    /// Wand-style fixture: one `mod_family` (`WeaponDamageTypePrefix`) expands
    /// into multiple distinct mod_text templates plus several rolled tiers per
    /// template. I032-04 follow-up 4 expects one picker entry per template,
    /// not per family — so this fixture should yield 3 normal-prefix options
    /// on `Wands`, all sharing the same `mod_family`.
    fn sample_wand_template_modifiers() -> Vec<ModifierRow> {
        vec![
            // Template A — "#% 增加法術傷害": two rolled tiers (T1 / T2).
            modifier_row(
                "Wands",
                "WeaponDamageTypePrefix",
                "prefix",
                "normal",
                "(105-119)% 增加法術傷害",
            ),
            modifier_row(
                "Wands",
                "WeaponDamageTypePrefix",
                "prefix",
                "normal",
                "(85-104)% 增加法術傷害",
            ),
            // Template B — "#% 增加火焰傷害": one tier.
            modifier_row(
                "Wands",
                "WeaponDamageTypePrefix",
                "prefix",
                "normal",
                "(28-30)% 增加火焰傷害",
            ),
            // Template C — combined "#% 增加法術傷害，+# 最大魔力".
            modifier_row(
                "Wands",
                "WeaponDamageTypePrefix",
                "prefix",
                "normal",
                "(20-23)% 增加法術傷害，+(30-39) 最大魔力",
            ),
        ]
    }

    #[test]
    fn slots_for_category_slug_covers_armour_and_accessories() {
        assert_eq!(slots_for_category_slug("Bows"), vec!["weapon"]);
        assert_eq!(slots_for_category_slug("Wands"), vec!["weapon", "offhand"]);
        assert_eq!(slots_for_category_slug("Shields"), vec!["offhand"]);
        assert_eq!(slots_for_category_slug("Body_Armours"), vec!["body"]);
        assert_eq!(slots_for_category_slug("Helmets"), vec!["helm"]);
        assert_eq!(slots_for_category_slug("Boots"), vec!["boots"]);
        assert_eq!(slots_for_category_slug("Gloves"), vec!["gloves"]);
        assert_eq!(slots_for_category_slug("Rings"), vec!["ring"]);
        assert_eq!(slots_for_category_slug("Amulets"), vec!["amulet"]);
        assert_eq!(slots_for_category_slug("Belts"), vec!["belt"]);
        assert_eq!(slots_for_category_slug("Quivers"), vec!["quiver"]);
        assert!(slots_for_category_slug("Talismans").is_empty());
    }

    #[test]
    fn slot_options_include_body_and_helm() {
        let bases = sample_bases();
        let options = slot_options_from_bases(&bases);

        let body = options
            .iter()
            .find(|option| option.slot == "body")
            .expect("body armour slot option missing");
        assert_eq!(body.category_slug, "Body_Armours");
        assert_eq!(body.label, "胸甲");

        let helm = options
            .iter()
            .find(|option| option.slot == "helm")
            .expect("helm slot option missing");
        assert_eq!(helm.category_slug, "Helmets");
    }

    #[test]
    fn category_lookup_matches_attribute_suffixed_modifiers() {
        let bases = sample_bases();
        let modifiers = sample_modifiers();
        let slot_options = slot_options_from_bases(&bases);
        let affix_map = affix_options_by_category(&modifiers);

        // Build categories the same way load_gear_catalog does.
        let mut seen_slugs = HashSet::new();
        let mut categories = Vec::new();
        for option in &slot_options {
            if !seen_slugs.insert(option.category_slug.clone()) {
                continue;
            }
            let key = base_category_slug(&option.category_slug);
            let affix_options = affix_map.get(key).cloned().unwrap_or_default();
            categories.push((option.category_slug.clone(), affix_options));
        }

        let body = categories
            .iter()
            .find(|(slug, _)| slug == "Body_Armours")
            .expect("Body_Armours category missing");
        // Two distinct attribute-suffixed modifiers should merge.
        assert_eq!(body.1.len(), 2);

        let helm = categories
            .iter()
            .find(|(slug, _)| slug == "Helmets")
            .expect("Helmets category missing");
        assert_eq!(helm.1.len(), 1);

        let bow = categories
            .iter()
            .find(|(slug, _)| slug == "Bows")
            .expect("Bows category missing");
        assert_eq!(bow.1.len(), 1);

        let ring = categories
            .iter()
            .find(|(slug, _)| slug == "Rings")
            .expect("Rings category missing");
        assert_eq!(ring.1.len(), 1);
    }

    #[test]
    fn affix_options_source_priority_dedup() {
        // I032-04 follow-up 7: post source-priority dedup, `ColdDamage`
        // (which appears in both normal and essence) shows up only as
        // `normal` — the user-requested "[基礎] 中存在的不在 [精髓] 中顯示"
        // behaviour. Essence-exclusive families (none in this fixture for
        // prefix; `AuraEffect` is perfect_essence-suffix-only) still appear.
        let modifiers = sample_sceptre_modifiers();
        let map = affix_options_by_category(&modifiers);
        let sceptres = map
            .get("Sceptres")
            .expect("Sceptres entry missing in affix map");

        let cold_damage: Vec<&GearAffixOption> = sceptres
            .iter()
            .filter(|option| option.mod_family == "ColdDamage")
            .collect();
        assert_eq!(
            cold_damage.len(),
            1,
            "ColdDamage exists in normal + essence; dedup must keep only normal — got {:?}",
            cold_damage
                .iter()
                .map(|o| o.source_type.as_str())
                .collect::<Vec<_>>(),
        );
        assert_eq!(cold_damage[0].source_type, "normal");

        // desecrated is filtered out of the BD picker (UI scope = 6 sub-tabs).
        assert!(
            sceptres
                .iter()
                .all(|option| option.source_type != "desecrated"),
            "desecrated source_type must not appear in BD Manager affix options"
        );

        // perfect_essence stays visible when there's no normal counterpart
        // for the same (base, gen_type, template).
        assert!(
            sceptres
                .iter()
                .any(|option| option.mod_family == "AuraEffect"
                    && option.source_type == "perfect_essence"),
            "perfect_essence AuraEffect must remain — no normal/essence equivalent"
        );

        // Stable ordering: normal first, then essence, then perfect_essence.
        let mut last_rank = 0usize;
        for option in sceptres {
            let rank = modifier_source_order(&option.source_type);
            assert!(
                rank >= last_rank,
                "affix options must be sorted by BD_MANAGER_MODIFIER_SOURCES order"
            );
            last_rank = rank;
        }

        // `template` is the locale-stable identity key; `label` is the localized display string.
        for option in sceptres {
            assert!(
                !option.template.is_empty(),
                "GearAffixOption.template must be populated for source={} family={}",
                option.source_type,
                option.mod_family,
            );
            assert!(
                !option.label.is_empty(),
                "GearAffixOption.label must be populated for source={} family={}",
                option.source_type,
                option.mod_family,
            );
        }
    }

    /// Source-priority dedup keeps essence-exclusive templates: a template
    /// that exists only in `essence` (no `normal` row) must still be exposed
    /// under the essence sub-tab. Without this, BD Manager would silently
    /// hide essence-only affixes (e.g. some `Lacerated` templates).
    #[test]
    fn affix_options_keeps_essence_exclusive_template() {
        let modifiers = vec![
            modifier_row(
                "Sceptres",
                "ColdDamage",
                "prefix",
                "normal",
                "Adds (1-2) to (3-4) Cold Damage",
            ),
            modifier_row(
                "Sceptres",
                "FireDamage",
                "prefix",
                "essence",
                "Adds (10-15) to (20-25) Fire Damage",
            ),
        ];
        let map = affix_options_by_category(&modifiers);
        let sceptres = map.get("Sceptres").expect("Sceptres missing");
        assert_eq!(sceptres.len(), 2);
        let fire = sceptres
            .iter()
            .find(|o| o.mod_family == "FireDamage")
            .expect("FireDamage essence-exclusive option dropped");
        assert_eq!(fire.source_type, "essence");
    }

    /// Source-priority dedup must collapse the same template across
    /// `essence` and `perfect_essence`: the higher-priority `essence`
    /// keeps, `perfect_essence` is suppressed.
    #[test]
    fn affix_options_essence_outranks_perfect_essence() {
        let modifiers = vec![
            modifier_row(
                "Sceptres",
                "SpellPower",
                "prefix",
                "essence",
                "(20-30)% increased Spell Damage",
            ),
            modifier_row(
                "Sceptres",
                "SpellPower",
                "prefix",
                "perfect_essence",
                "(40-50)% increased Spell Damage",
            ),
        ];
        let map = affix_options_by_category(&modifiers);
        let sceptres = map.get("Sceptres").expect("Sceptres missing");
        assert_eq!(sceptres.len(), 1);
        assert_eq!(sceptres[0].source_type, "essence");
    }

    #[test]
    fn affix_options_split_by_template_within_family() {
        let modifiers = sample_wand_template_modifiers();
        let map = affix_options_by_category(&modifiers);
        let wands = map.get("Wands").expect("Wands entry missing in affix map");

        // 4 fixture rows → 3 buckets (two rows share Template A).
        assert_eq!(
            wands.len(),
            3,
            "one option per template, even when several rows share a mod_family",
        );

        // Every option in this fixture belongs to the same `mod_family`, but
        // each gets its own `template`.
        let templates: std::collections::HashSet<&str> = wands
            .iter()
            .map(|option| option.template.as_str())
            .collect();
        assert_eq!(
            templates.len(),
            3,
            "template strings must be distinct per bucket; got {templates:?}",
        );
        for option in wands {
            assert_eq!(
                option.mod_family, "WeaponDamageTypePrefix",
                "fixture only contains WeaponDamageTypePrefix rows",
            );
            assert_eq!(option.source_type, "normal");
            assert_eq!(option.generation_type, "prefix");
        }

        // Template-collapse smoke test: the two T1/T2 rows for "增加 #% 法術傷害"
        // (T1: 105-119, T2: 85-104) must produce a single shared bucket,
        // not two near-duplicate ones — the whole point of templating.
        let spell_options: Vec<&GearAffixOption> = wands
            .iter()
            .filter(|option| option.template == "#% 增加法術傷害")
            .collect();
        assert_eq!(
            spell_options.len(),
            1,
            "two T1/T2 rows must collapse to one bucket — got templates {:?}",
            wands
                .iter()
                .map(|o| o.template.as_str())
                .collect::<Vec<_>>(),
        );
    }

    /// I032-04 follow-up 7 attribute tagging: a `+# 力量` template that
    /// appears on `Gloves_str`, `Gloves_str_dex`, `Gloves_str_int` (the
    /// three str-containing variants) should carry
    /// `attribute_codes = ["str", "str_dex", "str_int"]` — sorted in
    /// canonical `attribute_code_rank` order. The catalog also tracks
    /// `Gloves_dex`, `Gloves_int`, `Gloves_dex_int` for OTHER affixes, so the
    /// per-base universe is the 6-variant set and the str-only coverage is
    /// not universal.
    #[test]
    fn affix_options_attribute_codes_partial_coverage() {
        let modifiers = vec![
            // +Strength on the three str-containing variants.
            modifier_row("Gloves_str", "Strength", "suffix", "normal", "+# 力量"),
            modifier_row("Gloves_str_dex", "Strength", "suffix", "normal", "+# 力量"),
            modifier_row("Gloves_str_int", "Strength", "suffix", "normal", "+# 力量"),
            // Force the per-base universe to include all 6 attribute
            // variants so the str-only coverage is genuinely partial. Each
            // of these rows is a different mod_family (PaddingX), so they
            // produce their own picker entries — only relevant here for
            // building the `attr_universe` set.
            modifier_row("Gloves_dex", "Padding1", "suffix", "normal", "+# 敏捷"),
            modifier_row("Gloves_int", "Padding2", "suffix", "normal", "+# 智慧"),
            modifier_row("Gloves_dex_int", "Padding3", "suffix", "normal", "+# 敏智"),
        ];
        let map = affix_options_by_category(&modifiers);
        let gloves = map.get("Gloves").expect("Gloves bucket missing");
        let strength = gloves
            .iter()
            .find(|option| option.mod_family == "Strength")
            .expect("Strength affix missing");
        assert_eq!(
            strength.attribute_codes,
            vec![
                "str".to_string(),
                "str_dex".to_string(),
                "str_int".to_string()
            ],
            "Strength must surface as [力, 力敏, 力智]; got {:?}",
            strength.attribute_codes,
        );
    }

    /// Universal affixes (appearing on every attribute variant the catalog
    /// tracks for that base) drop the attribute tag — the picker label
    /// reads just `[基礎 前綴] +# 生命` instead of listing all six codes.
    #[test]
    fn affix_options_attribute_codes_empty_when_universal() {
        let modifiers = vec![
            modifier_row("Gloves_str", "Life", "prefix", "normal", "+# 生命"),
            modifier_row("Gloves_dex", "Life", "prefix", "normal", "+# 生命"),
            modifier_row("Gloves_int", "Life", "prefix", "normal", "+# 生命"),
            modifier_row("Gloves_str_dex", "Life", "prefix", "normal", "+# 生命"),
            modifier_row("Gloves_str_int", "Life", "prefix", "normal", "+# 生命"),
            modifier_row("Gloves_dex_int", "Life", "prefix", "normal", "+# 生命"),
        ];
        let map = affix_options_by_category(&modifiers);
        let gloves = map.get("Gloves").expect("Gloves bucket missing");
        let life = &gloves[0];
        assert_eq!(
            life.attribute_codes,
            Vec::<String>::new(),
            "universal Life affix should have no attribute tag; got {:?}",
            life.attribute_codes,
        );
    }

    /// Unsuffixed bases (e.g. `Bows`, `Rings`) have a single-element
    /// attribute universe (`{""}`) and must never surface attribute tags.
    #[test]
    fn affix_options_attribute_codes_empty_for_unsuffixed_base() {
        let modifiers = vec![modifier_row(
            "Bows",
            "PhysicalDamage",
            "prefix",
            "normal",
            "+(10-20) to Physical Damage",
        )];
        let map = affix_options_by_category(&modifiers);
        let bows = map.get("Bows").expect("Bows missing");
        assert!(
            bows[0].attribute_codes.is_empty(),
            "unsuffixed bases must never carry attribute tags; got {:?}",
            bows[0].attribute_codes,
        );
    }

    /// Regression for the P1 fix: numeric `generation_type_id` from poe2db
    /// (`"1"` / `"2"`) is normalized at `read_modifier_rows` time. Hand-
    /// constructed `ModifierRow` fixtures with `"prefix"` / `"suffix"`
    /// already-English must continue to round-trip unchanged.
    #[test]
    fn affix_options_preserve_english_generation_type_id() {
        let modifiers = vec![modifier_row(
            "Bows",
            "PhysicalDamage",
            "prefix",
            "normal",
            "+(10-20) to Physical Damage",
        )];
        let map = affix_options_by_category(&modifiers);
        let bows = map.get("Bows").expect("Bows bucket missing");
        assert_eq!(bows.len(), 1);
        assert_eq!(bows[0].generation_type, "prefix");
    }
}
