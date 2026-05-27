//! Best obtainable modifier tier for Mobalytics pseudo affix shorthands.

use crate::storage::{
    affix_template_overlap_score, base_category_slug, ensure_resource_imported,
    templatize_mod_text, CatalogDb, CatalogResource, StorageError,
};

fn affix_compact_text(mod_text: &str, family: &str) -> String {
    let mut output = String::new();
    for ch in format!("{mod_text} {family}").to_lowercase().chars() {
        if ch.is_ascii_alphanumeric() || ('\u{4e00}'..='\u{9fff}').contains(&ch) {
            output.push(ch);
        }
    }
    output
}

fn text_has_evasion(text: &str) -> bool {
    text.contains("evasion") || text.contains("閃避") || text.contains("闪避")
}

fn text_has_armour(text: &str) -> bool {
    text.contains("armour")
        || text.contains("armor")
        || text.contains("護甲")
        || text.contains("护甲")
}

fn text_has_energy_shield(text: &str) -> bool {
    text.contains("energyshield") || text.contains("能量護盾") || text.contains("能量护盾")
}

fn text_has_resistance(text: &str) -> bool {
    text.contains("resistance") || text.contains("抗性") || text.contains("allresistances")
}

fn text_has_elemental_damage(text: &str) -> bool {
    if text.contains("increased") || text.contains("提高") {
        return false;
    }
    text.contains("colddamage")
        || text.contains("firedamage")
        || text.contains("lightningdamage")
        || text.contains("elementaldamage")
        || text.contains("addstoelementaldamage")
        || text.contains("元素点伤")
        || text.contains("元素點傷")
        || text.contains("元素傷害")
        || text.contains("元素伤害")
        || text.contains("冰冷傷害")
        || text.contains("冰冷伤害")
        || text.contains("火焰傷害")
        || text.contains("火焰伤害")
        || text.contains("閃電傷害")
        || text.contains("闪电伤害")
        || (text.contains("adds")
            && text.contains("damage")
            && (text.contains("cold")
                || text.contains("fire")
                || text.contains("lightning")
                || text.contains("elemental")
                || text.contains("冰冷")
                || text.contains("火焰")
                || text.contains("閃電")
                || text.contains("闪电")))
}

fn pseudo_row_matches(pseudo_slug: &str, mod_text: &str, family: &str) -> bool {
    let compact = affix_compact_text(mod_text, family);
    match pseudo_slug {
        // Mobalytics "flat elemental" — only flat/adds patterns, not "% increased elemental".
        "elemental_damage" => text_has_elemental_damage(&compact),
        "resistances" => text_has_resistance(&compact),
        "evasion" => text_has_evasion(&compact),
        "armour" => text_has_armour(&compact),
        "energy_shield" => text_has_energy_shield(&compact),
        "evasion_armour" => text_has_evasion(&compact) && text_has_armour(&compact),
        "evasion_energy_shield" => text_has_evasion(&compact) && text_has_energy_shield(&compact),
        "armour_energy_shield" => text_has_armour(&compact) && text_has_energy_shield(&compact),
        _ => false,
    }
}

/// Lowest `tier_number` obtainable at `character_level` across matching modifier rows.
pub fn best_pseudo_modifier_tier(
    db: &CatalogDb,
    category_slug: &str,
    generation_type: &str,
    pseudo_slug: &str,
    character_level: u32,
) -> Result<Option<i64>, StorageError> {
    if category_slug.trim().is_empty() || pseudo_slug.trim().is_empty() {
        return Ok(None);
    }
    ensure_resource_imported(db, CatalogResource::Modifiers)?;
    let target = base_category_slug(category_slug);
    let conn = db.connection()?;
    let sql = "SELECT m.category_slug, m.mod_text, m.tier_number, f.family
               FROM modifiers m
               INNER JOIN modifier_families f ON f.modifier_id = m.id
               WHERE m.source_type = 'normal'
                 AND (
                      m.generation_type_id = ?1
                      OR (?1 = 'prefix' AND m.generation_type_id = '1')
                      OR (?1 = 'suffix' AND m.generation_type_id = '2')
                      OR m.generation_type = ?1
                 )
                 AND m.requirement_level <= ?2";
    let mut stmt = conn.prepare(sql)?;
    let level = i64::from(character_level);
    let mut query = stmt.query((generation_type, level))?;
    let mut best: Option<i64> = None;
    while let Some(row) = query.next()? {
        let record_category_slug: String = row.get(0)?;
        if base_category_slug(&record_category_slug) != target {
            continue;
        }
        let mod_text: String = row.get(1)?;
        let tier_number: i64 = row.get(2)?;
        let family: String = row.get(3)?;
        if !pseudo_row_matches(pseudo_slug, &mod_text, &family) {
            continue;
        }
        best = Some(best.map_or(tier_number, |current| current.min(tier_number)));
    }
    Ok(best)
}

/// Pseudo tier when the build stores `template: pseudo:…` (BD Manager export).
pub fn best_pseudo_modifier_tier_for_template(
    db: &CatalogDb,
    category_slug: &str,
    generation_type: &str,
    pseudo_template: &str,
    character_level: u32,
) -> Result<Option<i64>, StorageError> {
    let slug = pseudo_template
        .trim()
        .strip_prefix("pseudo:")
        .unwrap_or(pseudo_template)
        .trim();
    if slug.is_empty() {
        return Ok(None);
    }
    let tier = best_pseudo_modifier_tier(db, category_slug, generation_type, slug, character_level)?;
    if tier.is_some() {
        return Ok(tier);
    }
    // Fallback: match pseudo rows whose templatized mod_text overlaps the saved pseudo template key.
    ensure_resource_imported(db, CatalogResource::Modifiers)?;
    let target = base_category_slug(category_slug);
    let conn = db.connection()?;
    let sql = "SELECT m.category_slug, m.mod_text, m.tier_number
               FROM modifiers m
               INNER JOIN modifier_families f ON f.modifier_id = m.id
               WHERE m.source_type = 'normal'
                 AND (
                      m.generation_type_id = ?1
                      OR (?1 = 'prefix' AND m.generation_type_id = '1')
                      OR (?1 = 'suffix' AND m.generation_type_id = '2')
                      OR m.generation_type = ?1
                 )
                 AND m.requirement_level <= ?2";
    let mut stmt = conn.prepare(sql)?;
    let level = i64::from(character_level);
    let mut query = stmt.query((generation_type, level))?;
    let mut best: Option<i64> = None;
    while let Some(row) = query.next()? {
        let record_category_slug: String = row.get(0)?;
        if base_category_slug(&record_category_slug) != target {
            continue;
        }
        let mod_text: String = row.get(1)?;
        let tier_number: i64 = row.get(2)?;
        let rolled = templatize_mod_text(&mod_text);
        if affix_template_overlap_score(pseudo_template, &rolled) == 0 {
            continue;
        }
        best = Some(best.map_or(tier_number, |current| current.min(tier_number)));
    }
    Ok(best)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pseudo_row_matches_elemental_and_resistances() {
        assert!(pseudo_row_matches(
            "elemental_damage",
            "Adds # to # Fire Damage",
            "FireDamage"
        ));
        assert!(!pseudo_row_matches(
            "elemental_damage",
            "(20-25)% increased Fire Damage",
            "FireDamage"
        ));
        assert!(pseudo_row_matches("resistances", "+#% to all Resistances", "AllResistances"));
        assert!(pseudo_row_matches("evasion", "+# to Evasion Rating", "EvasionRating"));
    }
}
