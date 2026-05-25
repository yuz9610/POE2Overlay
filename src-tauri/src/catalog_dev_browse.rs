//! Catalog Dev read-only browse over pipeline `catalog.db` + `areasInfo_{locale}.json`.

use std::collections::HashMap;
use std::fs;
use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::paths;
use crate::storage::catalog_db;
use crate::storage::StorageError;

const LOCALES: &[&str] = &["zh-TW", "zh-CN", "en"];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseRequest {
    pub domain: String,
    pub locale: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseDetailRequest {
    pub domain: String,
    pub locale: String,
    pub entry_id: String,
    #[serde(default)]
    pub section_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseEntry {
    pub id: String,
    pub display_name: String,
    pub section_id: Option<String>,
    pub section_label: Option<String>,
    pub subtitle: Option<String>,
    pub order: i64,
    pub is_town: bool,
    pub pending: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseSummary {
    pub domain: String,
    pub locale: String,
    pub entries: Vec<CatalogDevBrowseEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseDetail {
    pub domain: String,
    pub locale: String,
    pub entry_id: String,
    pub display_name: String,
    pub fields: Vec<CatalogDevBrowseField>,
    pub localized: HashMap<String, HashMap<String, String>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseField {
    pub key: String,
    pub label: String,
    pub value: String,
}

fn normalize_locale(locale: &str) -> Result<&'static str, String> {
    LOCALES
        .iter()
        .copied()
        .find(|code| *code == locale)
        .ok_or_else(|| format!("unsupported locale: {locale}"))
}

fn strip_bom(text: &str) -> &str {
    text.trim_start_matches('\u{feff}')
}

fn read_json_file(path: &Path) -> Result<Value, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(strip_bom(&raw)).map_err(|error| error.to_string())
}

fn localized_value(values: &Value, locale: &str) -> Option<String> {
    let object = values.as_object()?;
    for key in [locale, "zh-TW", "zh-CN", "en"] {
        if let Some(text) = object.get(key).and_then(Value::as_str) {
            if !text.is_empty() {
                return Some(text.to_string());
            }
        }
    }
    object
        .values()
        .filter_map(Value::as_str)
        .find(|text| !text.is_empty())
        .map(str::to_string)
}

fn localized_from_envelope(value: &Value, locale: &str) -> Option<String> {
    if let Some(text) = value.as_str() {
        return Some(text.to_string());
    }
    value
        .get("values")
        .and_then(|values| localized_value(values, locale))
}

fn slug_display_fallback(id: &str) -> String {
    id.replace('_', " ")
}

fn resolve_localized(
    conn: &Connection,
    resource: &str,
    record_key: &str,
    field: &str,
    locale: &str,
    fallback: &str,
) -> Result<String, StorageError> {
    for key in [locale, "zh-TW", "zh-CN", "en"] {
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM catalog_localized_text
                 WHERE resource = ?1 AND record_key = ?2 AND field = ?3 AND locale = ?4",
                params![resource, record_key, field, key],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(text) = value {
            if !text.is_empty() {
                return Ok(text);
            }
        }
    }
    Ok(fallback.to_string())
}

fn load_localized_map(
    conn: &Connection,
    resource: &str,
    record_key: &str,
) -> Result<HashMap<String, HashMap<String, String>>, StorageError> {
    let mut stmt = conn.prepare(
        "SELECT field, locale, value FROM catalog_localized_text
         WHERE resource = ?1 AND record_key = ?2
         ORDER BY field, locale",
    )?;
    let rows = stmt.query_map(params![resource, record_key], |row| {
        Ok((
            row.get::<_, String>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    })?;
    let mut map: HashMap<String, HashMap<String, String>> = HashMap::new();
    for row in rows {
        let (field, locale, value) = row?;
        map.entry(field).or_default().insert(locale, value);
    }
    Ok(map)
}

fn load_area_display_names(locale: &str) -> HashMap<String, String> {
    let path = paths::data_dir().join("poe2db-normalized/areas/map-records.json");
    let Ok(value) = read_json_file(&path) else {
        return HashMap::new();
    };
    let Some(records) = value.as_array() else {
        return HashMap::new();
    };
    let mut names = HashMap::new();
    for record in records {
        let Some(id) = record.get("id").and_then(Value::as_str) else {
            continue;
        };
        let display = record
            .get("displayName")
            .and_then(|value| localized_from_envelope(value, locale))
            .unwrap_or_else(|| slug_display_fallback(id));
        names.insert(id.to_string(), display);
    }
    names
}

fn load_areas_info(locale: &str) -> Result<Value, String> {
    let file_name = format!("areasInfo_{locale}.json");
    let path = paths::data_file(&file_name).ok_or_else(|| format!("missing {file_name}"))?;
    read_json_file(&path)
}

fn area_display_name(
    names: &HashMap<String, String>,
    id: &str,
    locale: &str,
    conn: &Connection,
) -> String {
    if let Some(name) = names.get(id) {
        return name.clone();
    }
    resolve_localized(conn, "areas", id, "name", locale, id)
        .unwrap_or_else(|_| slug_display_fallback(id))
}

fn json_array(value: &Value, key: &str) -> Vec<Value> {
    value
        .get(key)
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

fn browse_areas(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let areas_info = load_areas_info(locale)?;
    let display_names = load_area_display_names(locale);
    let mut entries = Vec::new();

    for section in json_array(&areas_info, "sections") {
        let section_id = section
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        let section_order = section.get("order").and_then(Value::as_i64).unwrap_or(0);
        let section_label = slug_display_fallback(&section_id);

        if let Some(town) = section.get("town") {
            let town_id = town.get("id").and_then(Value::as_str).unwrap_or_default();
            if !town_id.is_empty() {
                entries.push(CatalogDevBrowseEntry {
                    id: town_id.to_string(),
                    display_name: area_display_name(&display_names, town_id, locale, conn),
                    section_id: Some(section_id.clone()),
                    section_label: Some(section_label.clone()),
                    subtitle: Some("Town".to_string()),
                    order: 0,
                    is_town: true,
                    pending: town_id.starts_with("_dev_pending:"),
                });
            }
        }

        for map in json_array(&section, "maps") {
            let map_id = map.get("id").and_then(Value::as_str).unwrap_or_default();
            if map_id.is_empty() {
                continue;
            }
            let order = map.get("order").and_then(Value::as_i64).unwrap_or(0);
            entries.push(CatalogDevBrowseEntry {
                id: map_id.to_string(),
                display_name: area_display_name(&display_names, map_id, locale, conn),
                section_id: Some(section_id.clone()),
                section_label: Some(section_label.clone()),
                subtitle: None,
                order: section_order * 1000 + order,
                is_town: false,
                pending: map_id.starts_with("_dev_pending:"),
            });
        }
    }

    entries.sort_by(|left, right| {
        left.section_id
            .cmp(&right.section_id)
            .then(left.order.cmp(&right.order))
            .then(left.display_name.cmp(&right.display_name))
    });
    Ok(entries)
}

fn browse_skills(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT resource, slug, name, gem_class, cut_level
             FROM gems
             ORDER BY resource, slug",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, Option<i64>>(4)?,
            ))
        })
        .map_err(|error| error.to_string())?;

    let mut entries = Vec::new();
    for row in rows {
        let (resource, slug, legacy_name, gem_class, cut_level) = row.map_err(|e| e.to_string())?;
        let display_name = resolve_localized(conn, &resource, &slug, "name", locale, &legacy_name)
            .map_err(|error| error.to_string())?;
        let subtitle = match cut_level {
            Some(level) => Some(format!("{gem_class} · lv{level}")),
            None => Some(gem_class),
        };
        entries.push(CatalogDevBrowseEntry {
            id: format!("{resource}|{slug}"),
            display_name,
            section_id: Some(resource.clone()),
            section_label: Some(resource),
            subtitle,
            order: 0,
            is_town: false,
            pending: false,
        });
    }
    Ok(entries)
}

fn browse_item_bases(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT item_slug, name, group_name, category, requirement_level
             FROM item_bases
             ORDER BY group_name, category, requirement_level, name",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, i64>(4)?,
            ))
        })
        .map_err(|error| error.to_string())?;

    let mut entries = Vec::new();
    for row in rows {
        let (item_slug, legacy_name, group_name, category, level) =
            row.map_err(|error| error.to_string())?;
        let record_key = if item_slug.is_empty() {
            legacy_name.clone()
        } else {
            item_slug.clone()
        };
        let display_name =
            resolve_localized(conn, "item_bases", &record_key, "name", locale, &legacy_name)
                .map_err(|error| error.to_string())?;
        entries.push(CatalogDevBrowseEntry {
            id: record_key,
            display_name,
            section_id: Some(group_name.clone()),
            section_label: Some(group_name),
            subtitle: Some(format!("{category} · lv{level}")),
            order: level,
            is_town: false,
            pending: false,
        });
    }
    Ok(entries)
}

fn modifier_record_key(
    mod_families: &str,
    tier_number: i64,
    generation_type_id: &str,
) -> String {
    format!("{mod_families}|{tier_number}|{generation_type_id}")
}

fn browse_modifiers(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT mod_families, tier_number, generation_type_id, group_name, category,
                    generation_type, name, mod_text
             FROM modifiers
             ORDER BY group_name, category, mod_families, tier_number",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
            ))
        })
        .map_err(|error| error.to_string())?;

    let mut entries = Vec::new();
    for row in rows {
        let (
            mod_families,
            tier_number,
            generation_type_id,
            group_name,
            category,
            generation_type,
            legacy_name,
            legacy_mod_text,
        ) = row.map_err(|error| error.to_string())?;
        let record_key = modifier_record_key(&mod_families, tier_number, &generation_type_id);
        let display_name = resolve_localized(
            conn,
            "modifiers",
            &record_key,
            "mod_text",
            locale,
            if legacy_mod_text.is_empty() {
                &legacy_name
            } else {
                &legacy_mod_text
            },
        )
        .map_err(|error| error.to_string())?;
        entries.push(CatalogDevBrowseEntry {
            id: record_key,
            display_name,
            section_id: Some(group_name.clone()),
            section_label: Some(group_name),
            subtitle: Some(format!("{category} · {generation_type} · T{tier_number}")),
            order: tier_number,
            is_town: false,
            pending: false,
        });
    }
    Ok(entries)
}

pub fn load_catalog_dev_browse_summary(
    request: CatalogDevBrowseRequest,
) -> Result<CatalogDevBrowseSummary, String> {
    let locale = normalize_locale(&request.locale)?;
    log::info!(
        target: "catalog-dev-rust-browse",
        "browse summary domain={} locale={}",
        request.domain,
        locale
    );
    let conn = catalog_db().connection().map_err(|error| error.to_string())?;
    let entries = match request.domain.as_str() {
        "areas" => browse_areas(locale, &conn)?,
        "skills" => browse_skills(locale, &conn)?,
        "item-bases" => browse_item_bases(locale, &conn)?,
        "modifiers" => browse_modifiers(locale, &conn)?,
        other => return Err(format!("unsupported browse domain: {other}")),
    };
    log::debug!(
        target: "catalog-dev-rust-browse",
        "browse summary ready domain={} count={}",
        request.domain,
        entries.len()
    );
    Ok(CatalogDevBrowseSummary {
        domain: request.domain,
        locale: locale.to_string(),
        entries,
    })
}

fn push_field(fields: &mut Vec<CatalogDevBrowseField>, key: &str, label: &str, value: String) {
    if value.is_empty() {
        return;
    }
    fields.push(CatalogDevBrowseField {
        key: key.to_string(),
        label: label.to_string(),
        value,
    });
}

fn area_detail(
    locale: &str,
    entry_id: &str,
    section_id: Option<&str>,
    conn: &Connection,
) -> Result<CatalogDevBrowseDetail, String> {
    let areas_info = load_areas_info(locale)?;
    let display_names = load_area_display_names(locale);
    let display_name = area_display_name(&display_names, entry_id, locale, conn);

    let mut fields = Vec::new();
    push_field(&mut fields, "id", "Catalog id", entry_id.to_string());

    for section in json_array(&areas_info, "sections") {
        if section_id.is_some_and(|id| section.get("id").and_then(Value::as_str) != Some(id)) {
            continue;
        }
        let sid = section.get("id").and_then(Value::as_str).unwrap_or_default();
        if let Some(town) = section.get("town") {
            if town.get("id").and_then(Value::as_str) == Some(entry_id) {
                push_field(
                    &mut fields,
                    "defaultHint",
                    "Default hint",
                    town
                        .get("defaultHint")
                        .and_then(Value::as_str)
                        .unwrap_or_default()
                        .to_string(),
                );
                return Ok(CatalogDevBrowseDetail {
                    domain: "areas".to_string(),
                    locale: locale.to_string(),
                    entry_id: entry_id.to_string(),
                    display_name,
                    fields,
                    localized: HashMap::new(),
                });
            }
        }
        for map in json_array(&section, "maps") {
            if map.get("id").and_then(Value::as_str) != Some(entry_id) {
                continue;
            }
            push_field(
                &mut fields,
                "sectionId",
                "Section",
                sid.to_string(),
            );
            push_field(
                &mut fields,
                "hint",
                "Hint",
                map.get("hint").and_then(Value::as_str).unwrap_or_default().to_string(),
            );
            push_field(
                &mut fields,
                "townHint",
                "Town hint",
                map
                    .get("townHint")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string(),
            );
            if let Some(rewards) = map.get("rewards").and_then(Value::as_array) {
                for (index, reward) in rewards.iter().enumerate() {
                    let label = reward
                        .get("label")
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    let text = reward
                        .get("text")
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    let priority = reward
                        .get("priority")
                        .and_then(Value::as_str)
                        .unwrap_or_default();
                    push_field(
                        &mut fields,
                        &format!("reward-{index}"),
                        &format!("Reward: {label}"),
                        format!("{text} ({priority})"),
                    );
                }
            }
            return Ok(CatalogDevBrowseDetail {
                domain: "areas".to_string(),
                locale: locale.to_string(),
                entry_id: entry_id.to_string(),
                display_name,
                fields,
                localized: HashMap::new(),
            });
        }
    }
    Err(format!("area entry not found: {entry_id}"))
}

fn skill_detail(locale: &str, entry_id: &str, conn: &Connection) -> Result<CatalogDevBrowseDetail, String> {
    let (resource, slug) = entry_id
        .split_once('|')
        .ok_or_else(|| format!("invalid skill entry id: {entry_id}"))?;
    let mut stmt = conn
        .prepare(
            "SELECT gem_class, source_page, name, cut_level, raw_tags, source_url,
                    support_requirement_text, support_required_strength, support_required_dexterity,
                    support_required_intelligence, reservation_text, reservation_spirit,
                    extra_reservation_text, extra_reservation_spirit
             FROM gems WHERE resource = ?1 AND slug = ?2",
        )
        .map_err(|error| error.to_string())?;
    let row = stmt
        .query_row(params![resource, slug], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<i64>>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, i64>(7)?,
                row.get::<_, i64>(8)?,
                row.get::<_, i64>(9)?,
                row.get::<_, String>(10)?,
                row.get::<_, i64>(11)?,
                row.get::<_, String>(12)?,
                row.get::<_, i64>(13)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let display_name =
        resolve_localized(conn, resource, slug, "name", locale, &row.2).map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    push_field(&mut fields, "resource", "Resource", resource.to_string());
    push_field(&mut fields, "slug", "Slug", slug.to_string());
    push_field(&mut fields, "gemClass", "Gem class", row.0);
    push_field(&mut fields, "sourcePage", "Source page", row.1);
    push_field(
        &mut fields,
        "cutLevel",
        "Cut level",
        row.3.map(|v| v.to_string()).unwrap_or_default(),
    );
    push_field(&mut fields, "rawTags", "Tags", row.4);
    push_field(&mut fields, "sourceUrl", "Source URL", row.5);
    push_field(
        &mut fields,
        "supportRequirement",
        "Support requirement",
        row.6,
    );
    push_field(
        &mut fields,
        "requirements",
        "Requirements (STR/DEX/INT)",
        format!("{}/{}/{}", row.7, row.8, row.9),
    );
    push_field(&mut fields, "reservation", "Reservation", row.10);
    push_field(
        &mut fields,
        "reservationSpirit",
        "Reservation spirit",
        row.11.to_string(),
    );
    let localized = load_localized_map(conn, resource, slug).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "skills".to_string(),
        locale: locale.to_string(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

fn item_base_detail(locale: &str, entry_id: &str, conn: &Connection) -> Result<CatalogDevBrowseDetail, String> {
    let mut stmt = conn
        .prepare(
            "SELECT name, group_name, category, category_norm, category_root, category_slug,
                    attribute_category, attribute_code, requirement_level, requirement_strength,
                    requirement_dexterity, requirement_intelligence, item_slug, source
             FROM item_bases WHERE item_slug = ?1 OR (item_slug = '' AND name = ?1)
             LIMIT 1",
        )
        .map_err(|error| error.to_string())?;
    let row = stmt
        .query_row(params![entry_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, String>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, i64>(8)?,
                row.get::<_, i64>(9)?,
                row.get::<_, i64>(10)?,
                row.get::<_, i64>(11)?,
                row.get::<_, String>(12)?,
                row.get::<_, String>(13)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let record_key = if row.12.is_empty() {
        row.0.clone()
    } else {
        row.12.clone()
    };
    let display_name =
        resolve_localized(conn, "item_bases", &record_key, "name", locale, &row.0)
            .map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    push_field(&mut fields, "itemSlug", "Item slug", record_key.clone());
    push_field(&mut fields, "group", "Group", row.1);
    push_field(&mut fields, "category", "Category", row.2);
    push_field(&mut fields, "categoryNorm", "Category norm", row.3);
    push_field(&mut fields, "categoryRoot", "Category root", row.4);
    push_field(&mut fields, "categorySlug", "Category slug", row.5);
    push_field(&mut fields, "attributeCategory", "Attribute category", row.6);
    push_field(&mut fields, "attributeCode", "Attribute code", row.7);
    push_field(
        &mut fields,
        "requirementLevel",
        "Requirement level",
        row.8.to_string(),
    );
    push_field(
        &mut fields,
        "requirements",
        "Requirements (STR/DEX/INT)",
        format!("{}/{}/{}", row.9, row.10, row.11),
    );
    push_field(&mut fields, "source", "Source", row.13);
    let localized = load_localized_map(conn, "item_bases", &record_key).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "item-bases".to_string(),
        locale: locale.to_string(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

fn modifier_detail(locale: &str, entry_id: &str, conn: &Connection) -> Result<CatalogDevBrowseDetail, String> {
    let parts: Vec<&str> = entry_id.split('|').collect();
    if parts.len() != 3 {
        return Err(format!("invalid modifier entry id: {entry_id}"));
    }
    let mod_families = parts[0];
    let tier_number: i64 = parts[1].parse().map_err(|_| "invalid modifier tier".to_string())?;
    let generation_type_id = parts[2];
    let mut stmt = conn
        .prepare(
            "SELECT group_name, category, source_type, source_title, generation_type,
                    tier, requirement_level, name, mod_text, tags, mod_families, spawn_no, source
             FROM modifiers
             WHERE mod_families = ?1 AND tier_number = ?2 AND generation_type_id = ?3
             LIMIT 1",
        )
        .map_err(|error| error.to_string())?;
    let row = stmt
        .query_row(params![mod_families, tier_number, generation_type_id], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, String>(5)?,
                row.get::<_, i64>(6)?,
                row.get::<_, String>(7)?,
                row.get::<_, String>(8)?,
                row.get::<_, String>(9)?,
                row.get::<_, String>(10)?,
                row.get::<_, String>(11)?,
                row.get::<_, String>(12)?,
            ))
        })
        .map_err(|error| error.to_string())?;
    let record_key = entry_id.to_string();
    let display_name = resolve_localized(
        conn,
        "modifiers",
        &record_key,
        "mod_text",
        locale,
        if row.8.is_empty() { &row.7 } else { &row.8 },
    )
    .map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    push_field(&mut fields, "modFamilies", "Mod families", row.10);
    push_field(&mut fields, "group", "Group", row.0);
    push_field(&mut fields, "category", "Category", row.1);
    push_field(&mut fields, "sourceType", "Source type", row.2);
    push_field(&mut fields, "sourceTitle", "Source title", row.3);
    push_field(&mut fields, "generationType", "Generation type", row.4);
    push_field(&mut fields, "tier", "Tier", row.5);
    push_field(
        &mut fields,
        "requirementLevel",
        "Requirement level",
        row.6.to_string(),
    );
    push_field(&mut fields, "name", "Name", row.7);
    push_field(&mut fields, "modText", "Mod text", row.8);
    push_field(&mut fields, "tags", "Tags", row.9);
    push_field(&mut fields, "spawnNo", "Spawn no", row.11);
    push_field(&mut fields, "source", "Source", row.12);
    let localized = load_localized_map(conn, "modifiers", &record_key).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "modifiers".to_string(),
        locale: locale.to_string(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

pub fn load_catalog_dev_browse_detail(
    request: CatalogDevBrowseDetailRequest,
) -> Result<CatalogDevBrowseDetail, String> {
    let locale = normalize_locale(&request.locale)?;
    log::info!(
        target: "catalog-dev-rust-browse",
        "browse detail domain={} locale={} id={}",
        request.domain,
        locale,
        request.entry_id
    );
    let conn = catalog_db().connection().map_err(|error| error.to_string())?;
    match request.domain.as_str() {
        "areas" => area_detail(
            locale,
            &request.entry_id,
            request.section_id.as_deref(),
            &conn,
        ),
        "skills" => skill_detail(locale, &request.entry_id, &conn),
        "item-bases" => item_base_detail(locale, &request.entry_id, &conn),
        "modifiers" => modifier_detail(locale, &request.entry_id, &conn),
        other => Err(format!("unsupported browse domain: {other}")),
    }
}
