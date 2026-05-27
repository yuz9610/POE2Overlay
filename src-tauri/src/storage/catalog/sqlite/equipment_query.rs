//! Indexed SQL lookups for equipment recommendations.

use std::collections::HashMap;

use super::db::CatalogDb;
use super::import_catalog::ensure_resource_imported;
use super::modifier_query::{
    affix_template_overlap_score, base_category_slug, cross_locale_template_match,
    templatize_mod_text,
};
use crate::storage::catalog::category_norm::matches_category;
use crate::storage::catalog::resource::CatalogResource;
use crate::storage::error::StorageError;

#[derive(Debug, Clone)]
pub struct ItemBaseRow {
    pub item_slug: String,
    pub name: String,
    pub group_name: String,
    pub category: String,
    pub category_slug: String,
    pub requirement_level: i64,
}

#[derive(Debug, Clone)]
pub struct ItemCategoryRow {
    pub group_name: String,
    pub category: String,
}

/// Resolve 1.0 `baseRefs` (catalog `item_slug` values) into rows containing
/// display name, group, category and requirement level. Order follows the
/// input `slugs` vector.
pub fn item_bases_for_slugs(
    db: &CatalogDb,
    slugs: &[String],
) -> Result<Vec<ItemBaseRow>, StorageError> {
    ensure_resource_imported(db, CatalogResource::ItemBases)?;
    if slugs.is_empty() {
        return Ok(Vec::new());
    }

    let conn = db.connection()?;
    let placeholders = slugs.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
    let sql = format!(
        "SELECT item_slug, name, group_name, category, category_slug, requirement_level
         FROM item_bases
         WHERE item_slug IN ({placeholders})"
    );

    let mut stmt = conn.prepare(&sql)?;
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = Vec::with_capacity(slugs.len());
    for slug in slugs {
        params_vec.push(Box::new(slug.clone()));
    }
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let mut by_slug: std::collections::HashMap<String, ItemBaseRow> =
        std::collections::HashMap::new();
    let mut query = stmt.query(params_refs.as_slice())?;
    while let Some(row) = query.next()? {
        let item_slug: String = row.get(0)?;
        let name: String = row.get(1)?;
        let group_name: String = row.get(2)?;
        let category: String = row.get(3)?;
        let category_slug: String = row.get(4)?;
        let requirement_level: i64 = row.get(5)?;
        by_slug.insert(
            item_slug.clone(),
            ItemBaseRow {
                item_slug,
                name,
                group_name,
                category,
                category_slug,
                requirement_level,
            },
        );
    }
    let mut rows = Vec::new();
    for slug in slugs {
        if let Some(row) = by_slug.remove(slug) {
            rows.push(row);
        }
    }
    Ok(rows)
}

pub fn item_category_for_slug(
    db: &CatalogDb,
    category_slug: &str,
) -> Result<Option<ItemCategoryRow>, StorageError> {
    ensure_resource_imported(db, CatalogResource::ItemBases)?;
    let slug = category_slug.trim();
    if slug.is_empty() {
        return Ok(None);
    }

    let conn = db.connection()?;
    let mut stmt = conn.prepare(
        "SELECT group_name, category, category_slug
         FROM item_bases
         WHERE category_slug = ?1
            OR category_slug LIKE ?1 || '_%'
         ORDER BY requirement_level, name
         LIMIT 1",
    )?;
    let mut rows = stmt.query([slug])?;
    if let Some(row) = rows.next()? {
        return Ok(Some(ItemCategoryRow {
            group_name: row.get(0)?,
            category: row.get(1)?,
        }));
    }
    Ok(None)
}

/// Item level used for modifier tier lookups: at least character level, and at
/// least the highest base `requirement_level` the character can wear from the pool.
pub fn modifier_lookup_level(pool_rows: &[ItemBaseRow], character_level: u32) -> u32 {
    let best_base_level = pool_rows
        .iter()
        .filter(|row| row.requirement_level <= character_level as i64)
        .map(|row| row.requirement_level)
        .max()
        .unwrap_or(0);
    character_level.max(best_base_level.max(0) as u32)
}

fn best_tier_in_buckets(
    mod_texts_and_tiers: &[(String, i64)],
    saved_template: Option<&str>,
    mod_family: Option<&str>,
) -> Option<i64> {
    let mut buckets: HashMap<String, i64> = HashMap::new();
    for (mod_text, tier_number) in mod_texts_and_tiers {
        let bucket = templatize_mod_text(mod_text);
        buckets
            .entry(bucket)
            .and_modify(|best| *best = (*best).min(*tier_number))
            .or_insert(*tier_number);
    }
    if buckets.is_empty() {
        return None;
    }

    let Some(saved) = saved_template.map(str::trim).filter(|value| !value.is_empty()) else {
        return buckets.values().min().copied();
    };

    let saved_tpl = templatize_mod_text(saved);
    if let Some(tier) = buckets.get(&saved_tpl).copied() {
        return Some(tier);
    }

    let mut best_match: Option<(usize, i64)> = None;
    for (bucket_tpl, tier) in &buckets {
        let score = affix_template_overlap_score(saved, bucket_tpl);
        if score == 0 && !cross_locale_template_match(saved, bucket_tpl, mod_family) {
            continue;
        }
        let rank = score.max(1);
        if best_match.is_none_or(|(best_score, _)| rank > best_score) {
            best_match = Some((rank, *tier));
        }
    }
    if let Some((_, tier)) = best_match {
        return Some(tier);
    }

    None
}

fn collect_category_slug_modifier_rows(
    stmt: &mut rusqlite::Statement<'_>,
    params: &[&dyn rusqlite::ToSql],
    target_category_slug: &str,
) -> rusqlite::Result<Vec<(String, i64)>> {
    let mut rows = Vec::new();
    let mut query = stmt.query(params)?;
    while let Some(row) = query.next()? {
        let record_category_slug: String = row.get(0)?;
        if base_category_slug(&record_category_slug) != target_category_slug {
            continue;
        }
        let mod_text: String = row.get(1)?;
        let tier_number: i64 = row.get(2)?;
        rows.push((mod_text, tier_number));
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
           AND (
                m.generation_type_id = ?2
                OR (?2 = 'prefix' AND m.generation_type_id = '1')
                OR (?2 = 'suffix' AND m.generation_type_id = '2')
                OR m.generation_type = ?2
           )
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

    let mut collected = Vec::new();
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
        collected.push((mod_text, tier_number));
    }
    Ok(best_tier_in_buckets(&collected, None, Some(mod_family)))
}

pub fn best_modifier_tier_for_category_slug(
    db: &CatalogDb,
    category_slug: &str,
    generation_type: &str,
    source_type: Option<&str>,
    mod_family: &str,
    template: Option<&str>,
    character_level: u32,
) -> Result<Option<i64>, StorageError> {
    ensure_resource_imported(db, CatalogResource::Modifiers)?;
    let families = affix_family_candidates(mod_family);
    if families.is_empty() || category_slug.trim().is_empty() {
        return Ok(None);
    }

    let source_type = source_type.unwrap_or("normal").trim();
    let generation_type = generation_type.trim();
    let family_placeholders = families.iter().map(|_| "?").collect::<Vec<_>>().join(", ");
    let sql = format!(
        "SELECT m.category_slug, m.mod_text, m.tier_number
         FROM modifiers m
         INNER JOIN modifier_families f ON f.modifier_id = m.id
         WHERE m.source_type = ?1
           AND (
                m.generation_type_id = ?2
                OR (?2 = 'prefix' AND m.generation_type_id = '1')
                OR (?2 = 'suffix' AND m.generation_type_id = '2')
                OR m.generation_type = ?2
           )
           AND m.requirement_level <= ?3
           AND f.family IN ({family_placeholders})"
    );

    let conn = db.connection()?;
    let mut stmt = conn.prepare(&sql)?;
    let mut params_vec: Vec<Box<dyn rusqlite::ToSql>> = vec![
        Box::new(source_type.to_string()),
        Box::new(generation_type.to_string()),
        Box::new(i64::from(character_level)),
    ];
    for family in &families {
        params_vec.push(Box::new((*family).to_string()));
    }
    let params_refs: Vec<&dyn rusqlite::ToSql> = params_vec.iter().map(|p| p.as_ref()).collect();

    let target_category_slug = base_category_slug(category_slug);
    let collected = collect_category_slug_modifier_rows(
        &mut stmt,
        params_refs.as_slice(),
        target_category_slug,
    )?;
    Ok(best_tier_in_buckets(
        &collected,
        template.map(str::trim).filter(|value| !value.is_empty()),
        Some(mod_family),
    ))
}

fn affix_family_candidates(mod_family: &str) -> Vec<&str> {
    match mod_family {
        "ElementalDamage" => vec!["LightningDamage", "FireDamage", "ColdDamage"],
        "GemLevelProjectile" => vec![mod_family, "IncreaseSocketedGemLevel"],
        "LocalIncreasedAttackSpeed" => vec![mod_family, "IncreasedAttackSpeed"],
        _ => vec![mod_family],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn best_tier_in_buckets_picks_matching_template_not_other_family_template() {
        let rows = vec![
            ("+# to maximum Mana".to_string(), 1),
            ("+# to maximum Life".to_string(), 6),
            ("+# to maximum Life".to_string(), 7),
        ];
        let tier =
            best_tier_in_buckets(&rows, Some("#+ to maximum Life"), Some("IncreasedLife")).unwrap();
        assert_eq!(tier, 6);
    }

    #[test]
    fn best_tier_in_buckets_matches_localized_life_template() {
        let rows = vec![
            ("+# to maximum Mana".to_string(), 1),
            ("+# 最大生命".to_string(), 5),
            ("+# 最大生命".to_string(), 6),
        ];
        let tier =
            best_tier_in_buckets(&rows, Some("#+ to maximum Life"), Some("IncreasedLife")).unwrap();
        assert_eq!(tier, 5);
    }

    #[test]
    fn best_tier_in_buckets_without_template_uses_strongest_across_buckets() {
        let rows = vec![
            ("+# to maximum Mana".to_string(), 1),
            ("+# to maximum Life".to_string(), 6),
        ];
        let tier = best_tier_in_buckets(&rows, None, Some("IncreasedLife")).unwrap();
        assert_eq!(tier, 1);
    }
}
