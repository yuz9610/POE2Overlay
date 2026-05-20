#[cfg(not(feature = "catalog-sqlite"))]
use std::sync::OnceLock;

use serde::Serialize;
use serde_json::Value;

#[cfg(not(feature = "catalog-sqlite"))]
use crate::storage::{matches_category, read_catalog_json, CatalogResource};

#[cfg(feature = "catalog-sqlite")]
use crate::storage::{
    best_modifier_tier, catalog_db, ensure_resource_imported, item_bases_for_pool, CatalogResource,
    ItemBaseRow, StorageError,
};

#[cfg(not(feature = "catalog-sqlite"))]
static ITEM_BASES: OnceLock<Value> = OnceLock::new();
#[cfg(not(feature = "catalog-sqlite"))]
static MODIFIERS: OnceLock<Value> = OnceLock::new();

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

#[cfg(not(feature = "catalog-sqlite"))]
fn cached_item_bases() -> Result<&'static Value, Box<dyn std::error::Error>> {
    if let Some(value) = ITEM_BASES.get() {
        return Ok(value);
    }
    let value = read_catalog_json(CatalogResource::ItemBases)?;
    let _ = ITEM_BASES.set(value);
    Ok(ITEM_BASES.get().expect("item bases cache initialized"))
}

#[cfg(not(feature = "catalog-sqlite"))]
fn cached_modifiers() -> Result<&'static Value, Box<dyn std::error::Error>> {
    if let Some(value) = MODIFIERS.get() {
        return Ok(value);
    }
    let value = read_catalog_json(CatalogResource::Modifiers)?;
    let _ = MODIFIERS.set(value);
    Ok(MODIFIERS.get().expect("modifiers cache initialized"))
}

/// Load item bases and modifiers into memory once (safe to call repeatedly).
pub fn preload() {
    #[cfg(feature = "catalog-sqlite")]
    {
        let db = catalog_db();
        for resource in [CatalogResource::ItemBases, CatalogResource::Modifiers] {
            if let Err(error) = ensure_resource_imported(db, resource) {
                log::error!(
                    target: "catalog",
                    "preload {} failed: {error}",
                    resource.label()
                );
            }
        }
    }

    #[cfg(not(feature = "catalog-sqlite"))]
    {
        if let Err(error) = cached_item_bases() {
            log::error!(target: "catalog", "preload item_bases failed: {error}");
        }
        if let Err(error) = cached_modifiers() {
            log::error!(target: "catalog", "preload modifiers failed: {error}");
        }
    }
}

fn string_field<'a>(value: &'a Value, field: &str) -> &'a str {
    value.get(field).and_then(Value::as_str).unwrap_or_default()
}

#[cfg(not(feature = "catalog-sqlite"))]
fn number_field(value: &Value, field: &str) -> Option<i64> {
    value.get(field).and_then(Value::as_i64)
}

#[cfg(not(feature = "catalog-sqlite"))]
fn affix_family_candidates(mod_family: &str) -> Vec<&str> {
    match mod_family {
        "ElementalDamage" => vec!["LightningDamage", "FireDamage", "ColdDamage"],
        "GemLevelProjectile" => vec![mod_family, "IncreaseSocketedGemLevel"],
        "LocalIncreasedAttackSpeed" => vec![mod_family, "IncreasedAttackSpeed"],
        _ => vec![mod_family],
    }
}

#[cfg(not(feature = "catalog-sqlite"))]
fn modifier_matches_family(modifier: &Value, mod_family: &str) -> bool {
    if mod_family == "GemLevelProjectile" && !string_field(modifier, "mod_text").contains("投射物")
    {
        return false;
    }
    let families = string_field(modifier, "mod_families")
        .split(',')
        .map(str::trim)
        .collect::<Vec<_>>();
    affix_family_candidates(mod_family)
        .into_iter()
        .any(|candidate| families.contains(&candidate))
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
    #[cfg(feature = "catalog-sqlite")]
    {
        equipment_recommendation_sqlite(gear, character_level)
            .map_err(|error| Box::new(error) as Box<dyn std::error::Error>)
    }

    #[cfg(not(feature = "catalog-sqlite"))]
    equipment_recommendation_json(gear, character_level)
}

#[cfg(feature = "catalog-sqlite")]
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

#[cfg(not(feature = "catalog-sqlite"))]
fn equipment_recommendation_json(
    gear: Value,
    character_level: u32,
) -> Result<EquipmentRecommendation, Box<dyn std::error::Error>> {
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

    let item_bases = cached_item_bases()?;
    let pool_bases = item_bases
        .as_array()
        .into_iter()
        .flatten()
        .filter(|base| string_field(base, "group") == group)
        .filter(|base| {
            matches_category(string_field(base, "category"), category)
                || base
                    .get("attribute_category")
                    .and_then(Value::as_str)
                    .is_some_and(|attribute_category| {
                        matches_category(attribute_category, category)
                    })
        })
        .filter(|base| pool_order.contains_key(string_field(base, "name")))
        .map(|base| {
            (
                string_field(base, "name").to_string(),
                number_field(base, "requirement_level").unwrap_or(0),
            )
        })
        .collect::<Vec<_>>();

    let base_names = if base_pool.is_empty() {
        Vec::new()
    } else {
        base_names_from_pool(&pool_bases, &pool_order, character_level)
    };

    let modifiers = cached_modifiers()?;
    let modifier_rows = modifiers.as_array().cloned().unwrap_or_default();
    let affixes = gear
        .get("affixes")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .map(|affix| {
            let generation_type = string_field(&affix, "generationType");
            let mod_family = string_field(&affix, "modFamily");
            let best = modifier_rows
                .iter()
                .filter(|modifier| string_field(modifier, "group") == group)
                .filter(|modifier| matches_category(string_field(modifier, "category"), category))
                .filter(|modifier| string_field(modifier, "source_type") == "normal")
                .filter(|modifier| string_field(modifier, "generation_type") == generation_type)
                .filter(|modifier| {
                    number_field(modifier, "requirement_level")
                        .is_none_or(|level| level <= character_level as i64)
                })
                .filter(|modifier| modifier_matches_family(modifier, mod_family))
                .min_by_key(|modifier| number_field(modifier, "tier_number").unwrap_or(i64::MAX));
            let tier_number = best.and_then(|modifier| number_field(modifier, "tier_number"));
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
