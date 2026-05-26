use std::collections::{HashMap, HashSet};

use serde::Serialize;
use serde_json::Value;

use crate::storage::{areas_loader_locale, read_areas_catalog, read_catalog_json, CatalogResource};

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

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GearSlotOption {
    pub slot: String,
    pub label: String,
    pub group: String,
    pub category: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GearCategoryCatalog {
    pub category: String,
    pub group: String,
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
}

fn slots_for_group_category(group: &str, category: &str, category_slug: &str) -> Vec<&'static str> {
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
        "Quivers" => return vec!["quiver"],
        "Boots" => return vec!["boots"],
        "Gloves" => return vec!["gloves"],
        "Rings" => return vec!["ring"],
        "Amulets" => return vec!["amulet"],
        "Belts" => return vec!["belt"],
        _ => {}
    }

    match group {
        "雙手武器" => vec!["weapon"],
        "單手武器" => vec!["weapon", "offhand"],
        "副手" if category == "箭袋" => vec!["quiver"],
        "副手" => vec!["offhand"],
        "護甲" if category == "鞋子" => vec!["boots"],
        "護甲" if category == "手套" => vec!["gloves"],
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
        if category.is_empty() {
            continue;
        }
        for slot in slots_for_group_category(group, category, category_slug) {
            let key = format!("{slot}\0{group}\0{category}");
            if seen.insert(key) {
                options.push(GearSlotOption {
                    slot: slot.to_string(),
                    label: category.to_string(),
                    group: group.to_string(),
                    category: category.to_string(),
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

    options.sort_by(|left, right| {
        left.slot
            .cmp(&right.slot)
            .then(left.label.cmp(&right.label))
    });
    options
}

fn bases_by_category(bases: &[Value]) -> HashMap<String, Vec<GearBaseEntry>> {
    let mut map: HashMap<String, Vec<GearBaseEntry>> = HashMap::new();
    for entry in bases {
        let category = entry
            .get("category")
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
        if category.is_empty() || name.is_empty() || item_slug.is_empty() {
            continue;
        }
        let level = entry
            .get("requirement_level")
            .and_then(Value::as_i64)
            .unwrap_or(0);
        map.entry(category.to_string())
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

fn affix_options_by_category(modifiers: &[Value]) -> HashMap<String, Vec<GearAffixOption>> {
    let mut map: HashMap<String, HashMap<String, GearAffixOption>> = HashMap::new();
    for entry in modifiers {
        let category = entry
            .get("category")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let mod_family = entry
            .get("mod_families")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim();
        if category.is_empty() || mod_family.is_empty() {
            continue;
        }
        let generation_type = entry
            .get("generation_type")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim()
            .to_string();
        let key = format!("{mod_family}\0{generation_type}");
        map.entry(category.to_string())
            .or_default()
            .entry(key)
            .or_insert_with(|| GearAffixOption {
                label: modifier_label_from_entry(entry, mod_family),
                mod_family: mod_family.to_string(),
                generation_type,
            });
    }

    let mut result = HashMap::new();
    for (category, affixes) in map {
        let mut options: Vec<GearAffixOption> = affixes.into_values().collect();
        options.sort_by(|left, right| left.label.cmp(&right.label));
        result.insert(category, options);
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

fn modifier_label_from_entry(entry: &Value, mod_family: &str) -> String {
    entry
        .get("mod_text")
        .and_then(Value::as_str)
        .or_else(|| entry.get("name_text").and_then(Value::as_str))
        .map(|text| {
            let trimmed = text.trim();
            if trimmed.chars().count() > 48 {
                format!("{}…", trimmed.chars().take(45).collect::<String>())
            } else {
                trimmed.to_string()
            }
        })
        .unwrap_or_else(|| mod_family.to_string())
}

pub fn load_modifier_families() -> Result<Vec<ModifierFamilyEntry>, String> {
    // I030-04 v1: BD Manager gear/modifier views still read from legacy JSON
    // catalogs that do not carry catalog_localized_text; labels are pre-baked
    // zh-TW. Locale aware re-read for these is deferred (see I030-04 doc).
    // Downgrade to trace post-accept; raise to debug if diagnosing locale
    // wiring for the future SQLite-backed implementation.
    log::trace!(
        target: "shared-rust-catalog",
        "load_modifier_families locale_runtime={} (note: legacy JSON path, not yet locale-aware)",
        areas_loader_locale()
    );
    let raw: Value =
        read_catalog_json(CatalogResource::Modifiers).map_err(|error| error.to_string())?;
    let Some(array) = raw.as_array() else {
        return Err("modifiers catalog is not an array".to_string());
    };

    let mut seen: HashMap<String, ModifierFamilyEntry> = HashMap::new();
    for entry in array {
        let mod_family = entry
            .get("mod_families")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim();
        if mod_family.is_empty() {
            continue;
        }
        let generation_type = entry
            .get("generation_type")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .trim()
            .to_string();
        let key = format!("{mod_family}\0{generation_type}");
        seen.entry(key).or_insert_with(|| ModifierFamilyEntry {
            mod_family: mod_family.to_string(),
            label: modifier_label_from_entry(entry, mod_family),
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
    // Same downgrade rationale as load_modifier_families (legacy JSON path).
    log::trace!(
        target: "shared-rust-catalog",
        "load_gear_catalog locale_runtime={} (note: legacy JSON path, not yet locale-aware)",
        areas_loader_locale()
    );
    let bases_raw: Value =
        read_catalog_json(CatalogResource::ItemBases).map_err(|error| error.to_string())?;
    let modifiers_raw: Value =
        read_catalog_json(CatalogResource::Modifiers).map_err(|error| error.to_string())?;
    let bases = bases_raw
        .as_array()
        .ok_or("item bases catalog is not an array")?;
    let modifiers = modifiers_raw
        .as_array()
        .ok_or("modifiers catalog is not an array")?;

    let slot_options = slot_options_from_bases(bases);
    let base_map = bases_by_category(bases);
    let affix_map = affix_options_by_category(modifiers);

    let mut categories = Vec::new();
    let mut seen_categories = HashSet::new();
    for option in &slot_options {
        if !seen_categories.insert(option.category.clone()) {
            continue;
        }
        let bases = base_map.get(&option.category).cloned().unwrap_or_default();
        let affix_options = affix_map.get(&option.category).cloned().unwrap_or_default();
        categories.push(GearCategoryCatalog {
            category: option.category.clone(),
            group: option.group.clone(),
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
    Ok(GearCatalogSummary {
        slot_options,
        categories,
    })
}
