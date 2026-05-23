use serde::Serialize;
use serde_json::Value;

use crate::storage::{
    best_modifier_tier, catalog_db, ensure_resource_imported, item_bases_for_pool, CatalogResource,
    ItemBaseRow, StorageError,
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipmentAffixRecommendation {
    pub mod_family: String,
    pub tier_label: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipmentRecommendation {
    pub base_names: Vec<String>,
    pub affixes: Vec<EquipmentAffixRecommendation>,
}

/// Load item bases and modifiers into SQLite once (safe to call repeatedly).
pub fn preload() {
    let db = catalog_db();
    for resource in [CatalogResource::ItemBases, CatalogResource::Modifiers] {
        if let Err(error) = ensure_resource_imported(db, resource) {
            log::error!(
                target: "overlay-rust-catalog",
                "preload {} failed: {error}",
                resource.label()
            );
        }
    }
}

fn string_field<'a>(value: &'a Value, field: &str) -> &'a str {
    value.get(field).and_then(Value::as_str).unwrap_or_default()
}

fn tier_label(generation_type: &str, tier_number: i64) -> String {
    format!(
        "{}{tier_number}",
        if generation_type == "前綴" {
            "P"
        } else {
            "S"
        }
    )
}

fn base_names_from_pool(
    pool_bases: &[(String, i64)],
    pool_order: &std::collections::HashMap<&str, usize>,
    character_level: u32,
) -> Vec<String> {
    let mut sorted = pool_bases.to_vec();
    sorted.sort_by_key(|(name, level)| {
        (
            *level,
            *pool_order.get(name.as_str()).unwrap_or(&usize::MAX),
        )
    });

    if sorted.is_empty() {
        return Vec::new();
    }

    if let Some((equipped_name, equipped_level)) = sorted
        .iter()
        .rev()
        .find(|(_, level)| *level <= character_level as i64)
    {
        let next_base = sorted
            .iter()
            .find(|(_, level)| *level > *equipped_level)
            .cloned();
        let mut names = vec![equipped_name.clone()];
        if let Some((next_name, next_level)) = next_base {
            if next_level == character_level as i64 + 1 {
                names.push(next_name);
            }
        }
        names
    } else {
        vec![sorted[0].0.clone()]
    }
}

pub fn equipment_recommendation(
    gear: Value,
    character_level: u32,
) -> Result<EquipmentRecommendation, Box<dyn std::error::Error>> {
    equipment_recommendation_sqlite(gear, character_level)
        .map_err(|error| Box::new(error) as Box<dyn std::error::Error>)
}

fn equipment_recommendation_sqlite(
    gear: Value,
    character_level: u32,
) -> Result<EquipmentRecommendation, StorageError> {
    let group = string_field(&gear, "group");
    let category = string_field(&gear, "category");
    let base_pool = gear
        .get("basePool")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|value| value.as_str().map(str::to_string))
        .collect::<Vec<_>>();
    let pool_order = base_pool
        .iter()
        .enumerate()
        .map(|(index, name)| (name.as_str(), index))
        .collect::<std::collections::HashMap<_, _>>();

    let db = catalog_db();
    let pool_rows = if base_pool.is_empty() {
        Vec::<ItemBaseRow>::new()
    } else {
        item_bases_for_pool(db, group, category, &base_pool)?
    };
    let pool_bases: Vec<(String, i64)> = pool_rows
        .into_iter()
        .map(|row| (row.name, row.requirement_level))
        .collect();
    let base_names = base_names_from_pool(&pool_bases, &pool_order, character_level);

    let affixes = gear
        .get("affixes")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .map(|affix| {
            let generation_type = string_field(&affix, "generationType");
            let mod_family = string_field(&affix, "modFamily");
            let mod_text_filter = (mod_family == "GemLevelProjectile").then_some("投射物");
            let tier_number = best_modifier_tier(
                db,
                group,
                category,
                generation_type,
                mod_family,
                character_level,
                mod_text_filter,
            )
            .ok()
            .flatten();
            EquipmentAffixRecommendation {
                mod_family: mod_family.to_string(),
                tier_label: tier_number.map(|tier| tier_label(generation_type, tier)),
            }
        })
        .collect();

    Ok(EquipmentRecommendation {
        base_names,
        affixes,
    })
}
