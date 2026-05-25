use std::fs;
use std::path::Path;

use rusqlite::{Connection, OptionalExtension, Row};
use serde::Serialize;

const BASELINE_SCHEMA_VERSION: i64 = 1;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogBaselineSnapshot {
    pub schema_version: i64,
    pub generated_at: String,
    pub source_db_path: String,
    pub db_schema_version: i64,
    pub domains: CatalogBaselineDomains,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogBaselineDomains {
    pub areas: BaselineAreasDomain,
    pub skills: BaselineSkillsDomain,
    #[serde(rename = "item-bases")]
    pub item_bases: BaselineItemBasesDomain,
    pub modifiers: BaselineModifiersDomain,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineAreasDomain {
    pub sections: Vec<BaselineAreaSection>,
    pub maps: Vec<BaselineAreaMap>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineAreaSection {
    pub name: String,
    pub sort_order: i64,
    pub town_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineAreaMap {
    pub name: String,
    pub section_name: String,
    pub town_name: String,
    pub hint: String,
    pub town_hint: String,
    pub reward_count: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineSkillsDomain {
    pub gems: Vec<BaselineGem>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineGem {
    pub resource: String,
    pub slug: String,
    pub name: String,
    pub source_url: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineItemBasesDomain {
    pub bases: Vec<BaselineItemBase>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineItemBase {
    pub item_slug: String,
    pub name: String,
    pub category_slug: String,
    pub group_name: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineModifiersDomain {
    pub families: Vec<BaselineModifierFamily>,
    pub tiers: Vec<BaselineModifierTier>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineModifierFamily {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BaselineModifierTier {
    pub row_key: String,
    pub family_id: String,
    pub mod_text: String,
    pub category_slug: String,
    pub tier_number: i64,
}

pub fn init_catalog_paths() -> Result<(), String> {
    crate::paths::init_data_dir().map_err(|message| message.to_string())
}

pub fn default_baseline_snapshot_path() -> std::path::PathBuf {
    crate::paths::data_dir()
        .join("stage")
        .join("diff")
        .join("baseline-snapshot.json")
}

fn default_catalog_db_path() -> std::path::PathBuf {
    crate::paths::data_dir().join("catalog.db")
}

pub fn export_catalog_baseline_to_file(
    output_path: &Path,
) -> Result<CatalogBaselineSnapshot, String> {
    let db_path = default_catalog_db_path();
    if !db_path.is_file() {
        return Err(format!(
            "catalog.db not found: {} (run the app once to import catalog data)",
            db_path.display()
        ));
    }

    let snapshot = export_catalog_baseline(&db_path)?;
    if let Some(parent) = output_path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let text = serde_json::to_string_pretty(&snapshot).map_err(|error| error.to_string())?;
    fs::write(output_path, format!("{text}\n")).map_err(|error| error.to_string())?;
    Ok(snapshot)
}

pub fn export_catalog_baseline(db_path: &Path) -> Result<CatalogBaselineSnapshot, String> {
    let conn = Connection::open(db_path).map_err(|error| error.to_string())?;
    let db_schema_version: i64 = conn
        .query_row(
            "SELECT version FROM schema_version WHERE id = 1",
            [],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;

    let sections = load_area_sections(&conn)?;
    let maps = load_area_maps(&conn)?;
    let gems = load_gems(&conn)?;
    let bases = load_item_bases(&conn)?;
    let (families, tiers) = load_modifiers(&conn)?;

    Ok(CatalogBaselineSnapshot {
        schema_version: BASELINE_SCHEMA_VERSION,
        generated_at: chrono::Utc::now().to_rfc3339(),
        source_db_path: db_path.display().to_string(),
        db_schema_version,
        domains: CatalogBaselineDomains {
            areas: BaselineAreasDomain { sections, maps },
            skills: BaselineSkillsDomain { gems },
            item_bases: BaselineItemBasesDomain { bases },
            modifiers: BaselineModifiersDomain { families, tiers },
        },
    })
}

fn load_area_sections(conn: &Connection) -> Result<Vec<BaselineAreaSection>, String> {
    if has_new_area_rows(conn)? {
        return load_catalog_area_sections(conn);
    }
    let mut stmt = conn
        .prepare(
            "SELECT s.name, s.sort_order, t.name AS town_name
             FROM area_sections s
             JOIN area_towns t ON t.section_id = s.id
             ORDER BY s.sort_order, s.name",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BaselineAreaSection {
                name: row.get(0)?,
                sort_order: row.get(1)?,
                town_name: row.get(2)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn load_area_maps(conn: &Connection) -> Result<Vec<BaselineAreaMap>, String> {
    if has_new_area_rows(conn)? {
        return load_catalog_area_maps(conn);
    }
    let mut stmt = conn
        .prepare(
            "SELECT m.name, s.name AS section_name, m.town_name, m.hint, m.town_hint,
                    (SELECT COUNT(*) FROM area_map_rewards r WHERE r.map_name = m.name) AS reward_count
             FROM area_maps m
             JOIN area_sections s ON m.section_id = s.id
             ORDER BY s.sort_order, m.name",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BaselineAreaMap {
                name: row.get(0)?,
                section_name: row.get(1)?,
                town_name: row.get(2)?,
                hint: row.get(3)?,
                town_hint: row.get(4)?,
                reward_count: row.get(5)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn table_exists(conn: &Connection, table: &str) -> Result<bool, String> {
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1",
            [table],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    Ok(count > 0)
}

fn has_new_area_rows(conn: &Connection) -> Result<bool, String> {
    if !table_exists(conn, "catalog_area_entries")? {
        return Ok(false);
    }
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM catalog_area_entries", [], |row| {
            row.get(0)
        })
        .map_err(|error| error.to_string())?;
    Ok(count > 0)
}

fn load_catalog_area_sections(conn: &Connection) -> Result<Vec<BaselineAreaSection>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT s.section_id, s.sort_order, COALESCE(t.area_id, '') AS town_id
             FROM catalog_area_sections s
             LEFT JOIN catalog_area_entries t
               ON t.section_id = s.section_id AND t.kind = 'town'
             ORDER BY s.sort_order, s.section_id",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BaselineAreaSection {
                name: row.get(0)?,
                sort_order: row.get(1)?,
                town_name: row.get(2)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn localized_area_value(
    conn: &Connection,
    record_key: &str,
    field: &str,
) -> Result<String, String> {
    let value: Option<String> = conn
        .query_row(
            "SELECT value FROM catalog_localized_text
             WHERE resource = 'areas' AND record_key = ?1 AND field = ?2 AND locale = 'zh-TW'",
            (record_key, field),
            |row| row.get(0),
        )
        .optional()
        .map_err(|error| error.to_string())?;
    Ok(value.unwrap_or_default())
}

fn load_catalog_area_maps(conn: &Connection) -> Result<Vec<BaselineAreaMap>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT e.area_id, e.section_id, e.town_id,
                    (SELECT COUNT(*) FROM catalog_area_rewards r WHERE r.area_id = e.area_id)
             FROM catalog_area_entries e
             JOIN catalog_area_sections s ON s.section_id = e.section_id
             WHERE e.kind = 'map'
             ORDER BY s.sort_order, e.sort_order, e.area_id",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let mut maps = Vec::new();
    for row in rows {
        let (area_id, section_id, town_id, reward_count) = row.map_err(|e| e.to_string())?;
        maps.push(BaselineAreaMap {
            hint: localized_area_value(conn, &area_id, "hint")?,
            town_hint: localized_area_value(conn, &area_id, "town_hint")?,
            name: area_id,
            section_name: section_id,
            town_name: town_id,
            reward_count,
        });
    }
    Ok(maps)
}

fn load_gems(conn: &Connection) -> Result<Vec<BaselineGem>, String> {
    let mut stmt = conn
        .prepare("SELECT resource, slug, name, source_url FROM gems ORDER BY resource, slug")
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BaselineGem {
                resource: row.get(0)?,
                slug: row.get(1)?,
                name: row.get(2)?,
                source_url: row.get(3)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn load_item_bases(conn: &Connection) -> Result<Vec<BaselineItemBase>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT item_slug, name, category_slug, group_name
             FROM item_bases
             WHERE TRIM(item_slug) != ''
             ORDER BY item_slug",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BaselineItemBase {
                item_slug: row.get(0)?,
                name: row.get(1)?,
                category_slug: row.get(2)?,
                group_name: row.get(3)?,
            })
        })
        .map_err(|error| error.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}

fn load_modifiers(
    conn: &Connection,
) -> Result<(Vec<BaselineModifierFamily>, Vec<BaselineModifierTier>), String> {
    let mut family_stmt = conn
        .prepare(
            "SELECT family, MIN(m.name) AS label
             FROM modifier_families mf
             JOIN modifiers m ON m.id = mf.modifier_id
             GROUP BY family
             ORDER BY family",
        )
        .map_err(|error| error.to_string())?;
    let families = family_stmt
        .query_map([], |row| {
            Ok(BaselineModifierFamily {
                id: row.get(0)?,
                label: row.get(1)?,
            })
        })
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;

    let mut tier_stmt = conn
        .prepare(
            "SELECT category_slug, source_type, generation_type_id, tier_number,
                    mod_families, requirement_level, spawn_no, mod_text
             FROM modifiers
             ORDER BY mod_families, category_slug, tier_number",
        )
        .map_err(|error| error.to_string())?;
    let tiers = tier_stmt
        .query_map([], map_modifier_tier_row)
        .map_err(|error| error.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())?;

    Ok((families, tiers))
}

fn map_modifier_tier_row(row: &Row<'_>) -> rusqlite::Result<BaselineModifierTier> {
    let category_slug: String = row.get(0)?;
    let source_type: String = row.get(1)?;
    let generation_type_id: String = row.get(2)?;
    let tier_number: i64 = row.get(3)?;
    let family_id: String = row.get(4)?;
    let requirement_level: i64 = row.get(5)?;
    let spawn_no: String = row.get(6)?;
    let mod_text: String = row.get(7)?;
    let row_key = modifier_tier_row_key(
        &category_slug,
        &source_type,
        &generation_type_id,
        tier_number,
        &family_id,
        requirement_level,
        &spawn_no,
    );
    Ok(BaselineModifierTier {
        row_key,
        family_id,
        mod_text,
        category_slug,
        tier_number,
    })
}

fn modifier_tier_row_key(
    category_slug: &str,
    source_type: &str,
    generation_type_id: &str,
    tier_number: i64,
    mod_families: &str,
    requirement_level: i64,
    spawn_no: &str,
) -> String {
    format!(
        "{category_slug}|{source_type}|{generation_type_id}|{tier_number}|{mod_families}|{requirement_level}|{spawn_no}"
    )
}
