//! Indexed SQL lookups for equipment recommendations (`catalog-sqlite`).

use super::db::CatalogDb;
use super::import_catalog::ensure_resource_imported;
use crate::storage::catalog::category_norm::matches_category;
use crate::storage::catalog::resource::CatalogResource;
use crate::storage::error::StorageError;

#[derive(Debug, Clone)]
pub struct ItemBaseRow {
    pub name: String,
    pub requirement_level: i64,
}

pub fn item_bases_for_pool(
    db: &CatalogDb,
    group: &str,
    category: &str,
    pool_names: &[String],
) -> Result<Vec<ItemBaseRow>, StorageError> {
    ensure_resource_imported(db, CatalogResource::ItemBases)?;
    if pool_names.is_empty() {
        return Ok(Vec::new());
    }

    let conn = db.connection()?;
    let placeholders = pool_names
        .iter()
        .map(|_| "?")
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!(
        "SELECT name, category, attribute_category, requirement_level
         FROM item_bases
         WHERE group_name = ?1 AND name IN ({placeholders})"
    );

    let mut stmt = conn.prepare(&sql)?;
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![Box::new(group.to_string())];
    for name in pool_names {
        params_vec.push(Box::new(name.clone()));
    }
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let mut rows = Vec::new();
    let mut query = stmt.query(params_refs.as_slice())?;
    while let Some(row) = query.next()? {
        let name: String = row.get(0)?;
        let record_category: String = row.get(1)?;
        let attribute_category: String = row.get(2)?;
        let requirement_level: i64 = row.get(3)?;
        if matches_category(&record_category, category)
            || (!attribute_category.is_empty() && matches_category(&attribute_category, category))
        {
            rows.push(ItemBaseRow {
                name,
                requirement_level,
            });
        }
    }
    Ok(rows)
}

pub fn best_modifier_tier(
    db: &CatalogDb,
    group: &str,
    category: &str,
    generation_type: &str,
    mod_family: &str,
    character_level: u32,
    mod_text_must_contain: Option<&str>,
) -> Result<Option<i64>, StorageError> {
    ensure_resource_imported(db, CatalogResource::Modifiers)?;
    let families = affix_family_candidates(mod_family);
    if families.is_empty() {
        return Ok(None);
    }

    let conn = db.connection()?;
    let family_placeholders = families.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
    let sql = format!(
        "SELECT m.id, m.category, m.mod_text, m.tier_number
         FROM modifiers m
         INNER JOIN modifier_families f ON f.modifier_id = m.id
         WHERE m.group_name = ?1
           AND m.source_type = 'normal'
           AND m.generation_type = ?2
           AND m.requirement_level <= ?3
           AND f.family IN ({family_placeholders})"
    );

    let mut stmt = conn.prepare(&sql)?;
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![
        Box::new(group.to_string()),
        Box::new(generation_type.to_string()),
        Box::new(i64::from(character_level)),
    ];
    for family in &families {
        params_vec.push(Box::new((*family).to_string()));
    }
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let mut best: Option<i64> = None;
    let mut query = stmt.query(params_refs.as_slice())?;
    while let Some(row) = query.next()? {
        let record_category: String = row.get(1)?;
        if !matches_category(&record_category, category) {
            continue;
        }
        let mod_text: String = row.get(2)?;
        if mod_text_must_contain.is_some_and(|needle| !mod_text.contains(needle)) {
            continue;
        }
        let tier_number: i64 = row.get(3)?;
        best = Some(best.map_or(tier_number, |current| current.min(tier_number)));
    }
    Ok(best)
}

fn affix_family_candidates(mod_family: &str) -> Vec<&str> {
    match mod_family {
        "ElementalDamage" => vec!["LightningDamage", "FireDamage", "ColdDamage"],
        "GemLevelProjectile" => vec![mod_family, "IncreaseSocketedGemLevel"],
        "LocalIncreasedAttackSpeed" => vec![mod_family, "IncreasedAttackSpeed"],
        _ => vec![mod_family],
    }
}
