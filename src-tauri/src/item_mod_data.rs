use serde::Serialize;
use serde_json::Value;

use crate::affix_shorthand::PSEUDO_AFFIX_MOD_FAMILY;
use crate::pseudo_affix_tier::{best_pseudo_modifier_tier, best_pseudo_modifier_tier_for_template};
use crate::storage::{
    best_modifier_tier, best_modifier_tier_for_category_slug, catalog_db, ensure_resource_imported,
    item_bases_for_slugs, item_category_for_slug, modifier_lookup_level, CatalogResource,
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
pub struct EquipmentUpgradeAffixRecommendation {
    pub mod_family: String,
    pub generation_type: String,
    pub source_type: Option<String>,
    pub template: Option<String>,
    pub tier_label: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipmentRecommendation {
    pub base_names: Vec<String>,
    /// Group / category derived from the gear's first resolvable `baseRef`.
    /// `null` when the base pool is empty or every slug is missing from the
    /// catalog. Frontend uses these to label the gear card.
    pub slot_label: Option<String>,
    pub group: Option<String>,
    pub category: Option<String>,
    pub affixes: Vec<EquipmentAffixRecommendation>,
    /// Optional affix that replaces base progression as the upgrade target.
    pub upgrade_affix: Option<EquipmentUpgradeAffixRecommendation>,
    /// `baseRefs` that could not be resolved against the catalog (warning hint).
    pub missing_base_refs: Vec<String>,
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
    let normalized = generation_type.trim().to_ascii_lowercase();
    let is_prefix = normalized == "prefix" || generation_type == "前綴";
    format!("{}{tier_number}", if is_prefix { "P" } else { "S" })
}

fn base_names_from_pool(pool_bases: &[ItemBaseRow], character_level: u32) -> Vec<String> {
    let mut sorted: Vec<&ItemBaseRow> = pool_bases.iter().collect();
    sorted.sort_by_key(|row| row.requirement_level);

    if sorted.is_empty() {
        return Vec::new();
    }

    if let Some(equipped) = sorted
        .iter()
        .rev()
        .find(|row| row.requirement_level <= character_level as i64)
    {
        let mut names = vec![equipped.name.clone()];
        if let Some(next_base) = sorted
            .iter()
            .find(|row| row.requirement_level > equipped.requirement_level)
        {
            if next_base.requirement_level == character_level as i64 + 1 {
                names.push(next_base.name.clone());
            }
        }
        names
    } else {
        vec![sorted[0].name.clone()]
    }
}

fn optional_string_field(value: &Value, field: &str) -> Option<String> {
    value
        .get(field)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(str::to_string)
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
    let base_refs = gear
        .get("baseRefs")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|value| value.as_str().map(str::to_string))
        .collect::<Vec<_>>();

    let db = catalog_db();
    let pool_rows = if base_refs.is_empty() {
        Vec::<ItemBaseRow>::new()
    } else {
        item_bases_for_slugs(db, &base_refs)?
    };
    let mut missing_base_refs = Vec::new();
    {
        let resolved: std::collections::HashSet<&str> =
            pool_rows.iter().map(|row| row.item_slug.as_str()).collect();
        for slug in &base_refs {
            if !resolved.contains(slug.as_str()) {
                missing_base_refs.push(slug.clone());
            }
        }
    }
    if !missing_base_refs.is_empty() {
        log::warn!(
            target: "overlay-rust-catalog",
            "equipment_recommendation missing baseRefs: {:?}",
            missing_base_refs
        );
    }
    let base_names = base_names_from_pool(&pool_rows, character_level);
    let lookup_level = modifier_lookup_level(&pool_rows, character_level);

    let category_slug = gear
        .get("categorySlug")
        .and_then(Value::as_str)
        .filter(|value| !value.trim().is_empty())
        .map(str::to_string)
        .or_else(|| pool_rows.first().map(|row| row.category_slug.clone()))
        .unwrap_or_default();

    let category_meta = if !category_slug.is_empty() {
        item_category_for_slug(db, &category_slug)?
    } else {
        None
    };
    let group = category_meta
        .as_ref()
        .map(|row| row.group_name.clone())
        .or_else(|| pool_rows.first().map(|row| row.group_name.clone()))
        .unwrap_or_default();
    let category = category_meta
        .as_ref()
        .map(|row| row.category.clone())
        .or_else(|| pool_rows.first().map(|row| row.category.clone()))
        .unwrap_or_default();

    let gear_id = optional_string_field(&gear, "id").unwrap_or_default();

    let affixes = gear
        .get("affixes")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
        .into_iter()
        .map(|affix| {
            let generation_type = string_field(&affix, "generationType");
            let mod_family = string_field(&affix, "modFamily");
            let source_type = optional_string_field(&affix, "sourceType");
            let template = optional_string_field(&affix, "template");
            let pseudo_affix = optional_string_field(&affix, "pseudoAffix");
            let mod_text_filter = (mod_family == "GemLevelProjectile").then_some("投射物");
            let tier_number = if mod_family == PSEUDO_AFFIX_MOD_FAMILY {
                pseudo_affix
                    .as_deref()
                    .and_then(|slug| {
                        best_pseudo_modifier_tier(
                            db,
                            &category_slug,
                            generation_type,
                            slug,
                            lookup_level,
                        )
                        .ok()
                        .flatten()
                    })
                    .or_else(|| {
                        template.as_deref().and_then(|pseudo_template| {
                            best_pseudo_modifier_tier_for_template(
                                db,
                                &category_slug,
                                generation_type,
                                pseudo_template,
                                lookup_level,
                            )
                            .ok()
                            .flatten()
                        })
                    })
            } else if !category_slug.is_empty() {
                best_modifier_tier_for_category_slug(
                    db,
                    &category_slug,
                    generation_type,
                    source_type.as_deref(),
                    mod_family,
                    template.as_deref(),
                    lookup_level,
                )
                .ok()
                .flatten()
                .or_else(|| {
                    if group.is_empty() || category.is_empty() {
                        None
                    } else {
                        best_modifier_tier(
                            db,
                            &group,
                            &category,
                            generation_type,
                            mod_family,
                            lookup_level,
                            mod_text_filter,
                        )
                        .ok()
                        .flatten()
                    }
                })
            } else {
                None
            };
            if tier_number.is_none() && !mod_family.is_empty() {
                log::debug!(
                    target: "overlay-rust-catalog",
                    "affix tier unresolved gear_id={gear_id} category_slug={category_slug} \
                     mod_family={mod_family} generation_type={generation_type} \
                     template={template:?} pseudo={pseudo_affix:?} lookup_level={lookup_level}"
                );
            }
            EquipmentAffixRecommendation {
                mod_family: mod_family.to_string(),
                tier_label: tier_number.map(|tier| tier_label(generation_type, tier)),
            }
        })
        .collect();

    let upgrade_affix = gear.get("upgradeByAffix").and_then(|affix| {
        let generation_type = string_field(affix, "generationType");
        let mod_family = string_field(affix, "modFamily");
        if generation_type.is_empty() || mod_family.is_empty() || category_slug.is_empty() {
            return None;
        }
        let source_type = optional_string_field(affix, "sourceType");
        let template = optional_string_field(affix, "template");
        let pseudo_affix = optional_string_field(affix, "pseudoAffix");
        let tier_number = if mod_family == PSEUDO_AFFIX_MOD_FAMILY {
            pseudo_affix
                .as_deref()
                .and_then(|slug| {
                    best_pseudo_modifier_tier(
                        db,
                        &category_slug,
                        generation_type,
                        slug,
                        lookup_level,
                    )
                    .ok()
                    .flatten()
                })
                .or_else(|| {
                    template.as_deref().and_then(|pseudo_template| {
                        best_pseudo_modifier_tier_for_template(
                            db,
                            &category_slug,
                            generation_type,
                            pseudo_template,
                            lookup_level,
                        )
                        .ok()
                        .flatten()
                    })
                })
        } else {
            best_modifier_tier_for_category_slug(
                db,
                &category_slug,
                generation_type,
                source_type.as_deref(),
                mod_family,
                template.as_deref(),
                lookup_level,
            )
            .ok()
            .flatten()
        };
        let tier_label = tier_number.map(|tier| tier_label(generation_type, tier));
        if tier_label.is_none() {
            log::debug!(
                target: "overlay-rust-catalog",
                "upgrade affix tier unresolved gear_id={gear_id} category_slug={category_slug} \
                 mod_family={mod_family} generation_type={generation_type} \
                 template={template:?} pseudo={pseudo_affix:?} lookup_level={lookup_level}"
            );
        }
        Some(EquipmentUpgradeAffixRecommendation {
            mod_family: mod_family.to_string(),
            generation_type: generation_type.to_string(),
            source_type,
            template,
            tier_label,
        })
    });

    let slot_label = if category.is_empty() {
        None
    } else {
        Some(category.clone())
    };

    Ok(EquipmentRecommendation {
        base_names,
        slot_label,
        group: if group.is_empty() { None } else { Some(group) },
        category: if category.is_empty() {
            None
        } else {
            Some(category)
        },
        affixes,
        upgrade_affix,
        missing_base_refs,
    })
}
