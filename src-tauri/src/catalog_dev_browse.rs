//! Catalog Dev read-only browse over pipeline `catalog.db`.

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::catalog_pipeline_util::catalog_candidate_db_path;
use crate::storage::catalog_db;
use crate::storage::CatalogDb;
use crate::storage::StorageError;

const LOCALES: &[&str] = &["zh-TW", "zh-CN", "en"];

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseRequest {
    pub domain: String,
    pub locale: String,
    #[serde(default)]
    pub source: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseDetailRequest {
    pub domain: String,
    pub locale: String,
    pub entry_id: String,
    #[serde(default)]
    pub section_id: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseEntry {
    pub id: String,
    pub display_name: String,
    pub section_id: Option<String>,
    pub section_label: Option<String>,
    pub group_path: Vec<String>,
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
    pub source: String,
    pub db_path: String,
    pub entries: Vec<CatalogDevBrowseEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDevBrowseDetail {
    pub domain: String,
    pub locale: String,
    pub source: String,
    pub db_path: String,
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

fn normalize_source(source: Option<&str>) -> Result<&'static str, String> {
    match source.unwrap_or("runtime") {
        "runtime" => Ok("runtime"),
        "candidate" => Ok("candidate"),
        other => Err(format!("unsupported catalog browse source: {other}")),
    }
}

fn browse_db(source: &str) -> Result<(Connection, String), String> {
    if source == "candidate" {
        let path = catalog_candidate_db_path();
        if !path.is_file() {
            return Err(format!(
                "candidate catalog.db not found: {}",
                path.display()
            ));
        }
        let db = CatalogDb::new(path.clone());
        let conn = db.connection().map_err(|error| error.to_string())?;
        return Ok((conn, path.display().to_string()));
    }
    let db = catalog_db();
    let conn = db.connection().map_err(|error| error.to_string())?;
    Ok((conn, db.path().display().to_string()))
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

fn area_display_name(id: &str, locale: &str, conn: &Connection) -> String {
    resolve_localized(conn, "areas", id, "name", locale, id)
        .unwrap_or_else(|_| slug_display_fallback(id))
}

fn area_reward_record_key(area_id: &str, sort_order: i64, reward_id: &str) -> String {
    format!("{area_id}|{sort_order}|{reward_id}")
}

fn section_label_for(
    conn: &Connection,
    cache: &mut HashMap<String, String>,
    section_id: &str,
    locale: &str,
) -> String {
    if let Some(existing) = cache.get(section_id) {
        return existing.clone();
    }
    // Each section owns exactly one town entry; use its localized area name as
    // the section label so that "act1" shows up as e.g. "克里墨"/"Clearfell"
    // instead of the raw slug.
    let town_id: Option<String> = conn
        .query_row(
            "SELECT area_id FROM catalog_area_entries
             WHERE section_id = ?1 AND kind = 'town'
             LIMIT 1",
            params![section_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .unwrap_or(None);
    let label = match town_id.as_deref() {
        Some(id) => resolve_localized(conn, "areas", id, "name", locale, section_id)
            .unwrap_or_else(|_| slug_display_fallback(section_id)),
        None => slug_display_fallback(section_id),
    };
    // I030-04 Accept downgrade: per-section trace; raise when diagnosing
    // missing town_id or wrong section_label.
    log::trace!(
        target: "catalog-dev-rust-browse",
        "browse_areas section_id={} town_id={:?} locale={} label={}",
        section_id,
        town_id,
        locale,
        label
    );
    cache.insert(section_id.to_string(), label.clone());
    label
}

fn browse_areas(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT e.area_id, e.section_id, e.kind, e.sort_order, e.pending
             FROM catalog_area_entries e
             JOIN catalog_area_sections s ON s.section_id = e.section_id
             ORDER BY s.sort_order, e.kind DESC, e.sort_order, e.area_id",
        )
        .map_err(|error| error.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
                row.get::<_, i64>(4)?,
            ))
        })
        .map_err(|error| error.to_string())?;

    let mut section_label_cache: HashMap<String, String> = HashMap::new();
    let mut entries = Vec::new();
    for row in rows {
        let (area_id, section_id, kind, order, pending) = row.map_err(|error| error.to_string())?;
        let section_label = section_label_for(conn, &mut section_label_cache, &section_id, locale);
        let is_town = kind == "town";
        entries.push(CatalogDevBrowseEntry {
            id: area_id.clone(),
            display_name: area_display_name(&area_id, locale, conn),
            section_id: Some(section_id),
            section_label: Some(section_label.clone()),
            group_path: if is_town {
                vec![section_label, "Town".to_string()]
            } else {
                vec![section_label]
            },
            subtitle: is_town.then(|| "Town".to_string()),
            order,
            is_town,
            pending: pending != 0,
        });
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
            section_label: Some(resource.clone()),
            group_path: vec![resource.clone()],
            subtitle,
            order: 0,
            is_town: false,
            pending: false,
        });
    }
    Ok(entries)
}

fn browse_item_bases(
    locale: &str,
    conn: &Connection,
) -> Result<Vec<CatalogDevBrowseEntry>, String> {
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
        let display_name = resolve_localized(
            conn,
            "item_bases",
            &record_key,
            "name",
            locale,
            &legacy_name,
        )
        .map_err(|error| error.to_string())?;
        let group_label = resolve_localized(
            conn,
            "item_bases",
            &record_key,
            "group",
            locale,
            &group_name,
        )
        .map_err(|error| error.to_string())?;
        let category_label = resolve_localized(
            conn,
            "item_bases",
            &record_key,
            "category",
            locale,
            &category,
        )
        .map_err(|error| error.to_string())?;
        entries.push(CatalogDevBrowseEntry {
            id: record_key,
            display_name,
            section_id: Some(group_name),
            section_label: Some(group_label.clone()),
            group_path: vec![group_label, category_label.clone()],
            subtitle: Some(format!("{category_label} · lv{level}")),
            order: level,
            is_town: false,
            pending: false,
        });
    }
    Ok(entries)
}

fn modifier_record_key(
    category_slug: &str,
    mod_families: &str,
    tier_number: i64,
    generation_type_id: &str,
) -> String {
    // 4-part key 與 import_catalog.rs::modifier_record_key 對齊；category_slug 必須在最前面，
    // 否則 modifier_detail 解析時無法把 mod_families 內可能出現的下底線跟 category 分開。
    format!("{category_slug}|{mod_families}|{tier_number}|{generation_type_id}")
}

fn slug_display_name(slug: &str) -> String {
    slug.replace('_', " ")
}

fn browse_modifiers(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT mod_families, tier_number, generation_type_id, group_name, category,
                    category_slug,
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
                row.get::<_, String>(8)?,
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
            category_slug,
            generation_type,
            legacy_name,
            legacy_mod_text,
        ) = row.map_err(|error| error.to_string())?;
        let record_key = modifier_record_key(
            &category_slug,
            &mod_families,
            tier_number,
            &generation_type_id,
        );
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
        let group_label =
            resolve_localized(conn, "modifiers", &record_key, "group", locale, &group_name)
                .map_err(|error| error.to_string())?;
        let category_fallback = if locale == "en" && category == group_name {
            slug_display_name(&category_slug)
        } else {
            category.clone()
        };
        let category_label = resolve_localized(
            conn,
            "modifiers",
            &record_key,
            "category",
            locale,
            &category_fallback,
        )
        .map_err(|error| error.to_string())?;
        let generation_label = resolve_localized(
            conn,
            "modifiers",
            &record_key,
            "generation_type",
            locale,
            &generation_type,
        )
        .map_err(|error| error.to_string())?;
        entries.push(CatalogDevBrowseEntry {
            id: record_key,
            display_name,
            section_id: Some(group_name),
            section_label: Some(group_label.clone()),
            group_path: vec![group_label, category_label.clone(), mod_families.clone()],
            subtitle: Some(format!(
                "{category_label} · {generation_label} · T{tier_number}"
            )),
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
    let source = normalize_source(request.source.as_deref())?;
    log::info!(
        target: "catalog-dev-rust-browse",
        "browse summary domain={} locale={} source={}",
        request.domain,
        locale,
        source
    );
    let (conn, db_path) = browse_db(source)?;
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
        source: source.to_string(),
        db_path,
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

fn attach_browse_source(
    mut detail: CatalogDevBrowseDetail,
    source: &str,
    db_path: &str,
) -> CatalogDevBrowseDetail {
    detail.source = source.to_string();
    detail.db_path = db_path.to_string();
    detail
}

fn area_detail(
    locale: &str,
    entry_id: &str,
    _section_id: Option<&str>,
    conn: &Connection,
) -> Result<CatalogDevBrowseDetail, String> {
    let (section_id, kind, town_id): (String, String, String) = conn
        .query_row(
            "SELECT section_id, kind, town_id
             FROM catalog_area_entries
             WHERE area_id = ?1",
            params![entry_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        )
        .map_err(|error| error.to_string())?;
    let display_name = area_display_name(entry_id, locale, conn);

    let mut fields = Vec::new();
    push_field(&mut fields, "id", "Catalog id", entry_id.to_string());
    push_field(&mut fields, "sectionId", "Section", section_id);
    push_field(&mut fields, "kind", "Kind", kind.clone());
    if kind == "town" {
        let default_hint = resolve_localized(conn, "areas", entry_id, "default_hint", locale, "")
            .map_err(|error| error.to_string())?;
        push_field(&mut fields, "defaultHint", "Default hint", default_hint);
    } else {
        push_field(&mut fields, "townId", "Town", town_id);
        let hint = resolve_localized(conn, "areas", entry_id, "hint", locale, "")
            .map_err(|error| error.to_string())?;
        let town_hint = resolve_localized(conn, "areas", entry_id, "town_hint", locale, "")
            .map_err(|error| error.to_string())?;
        push_field(&mut fields, "hint", "Hint", hint);
        push_field(&mut fields, "townHint", "Town hint", town_hint);

        let mut stmt = conn
            .prepare(
                "SELECT reward_id, sort_order, priority
                 FROM catalog_area_rewards
                 WHERE area_id = ?1
                 ORDER BY sort_order, reward_id",
            )
            .map_err(|error| error.to_string())?;
        let rewards = stmt
            .query_map(params![entry_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, i64>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })
            .map_err(|error| error.to_string())?;
        for (index, reward) in rewards.enumerate() {
            let (reward_id, sort_order, priority) = reward.map_err(|error| error.to_string())?;
            let record_key = area_reward_record_key(entry_id, sort_order, &reward_id);
            let label = resolve_localized(
                conn,
                "areas",
                &record_key,
                "reward_label",
                locale,
                &reward_id,
            )
            .map_err(|error| error.to_string())?;
            let text = resolve_localized(conn, "areas", &record_key, "reward_text", locale, "")
                .map_err(|error| error.to_string())?;
            push_field(
                &mut fields,
                &format!("reward-{index}"),
                &format!("Reward: {label}"),
                format!("{text} ({priority})"),
            );
        }
    }

    let localized = load_localized_map(conn, "areas", entry_id).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "areas".to_string(),
        locale: locale.to_string(),
        source: String::new(),
        db_path: String::new(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

fn skill_detail(
    locale: &str,
    entry_id: &str,
    conn: &Connection,
) -> Result<CatalogDevBrowseDetail, String> {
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
    let display_name = resolve_localized(conn, resource, slug, "name", locale, &row.2)
        .map_err(|e| e.to_string())?;
    let raw_tags = resolve_localized(conn, resource, slug, "raw_tags", locale, &row.4)
        .map_err(|e| e.to_string())?;
    let support_requirement = resolve_localized(
        conn,
        resource,
        slug,
        "support_requirement_text",
        locale,
        &row.6,
    )
    .map_err(|e| e.to_string())?;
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
    push_field(&mut fields, "rawTags", "Tags", raw_tags);
    push_field(&mut fields, "sourceUrl", "Source URL", row.5);
    push_field(
        &mut fields,
        "supportRequirement",
        "Support requirement",
        support_requirement,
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
        source: String::new(),
        db_path: String::new(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

fn item_base_detail(
    locale: &str,
    entry_id: &str,
    conn: &Connection,
) -> Result<CatalogDevBrowseDetail, String> {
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
    let display_name = resolve_localized(conn, "item_bases", &record_key, "name", locale, &row.0)
        .map_err(|e| e.to_string())?;
    let group_label = resolve_localized(conn, "item_bases", &record_key, "group", locale, &row.1)
        .map_err(|e| e.to_string())?;
    let category_label =
        resolve_localized(conn, "item_bases", &record_key, "category", locale, &row.2)
            .map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    push_field(&mut fields, "itemSlug", "Item slug", record_key.clone());
    push_field(&mut fields, "group", "Group", group_label);
    push_field(&mut fields, "category", "Category", category_label);
    push_field(&mut fields, "categoryNorm", "Category norm", row.3);
    push_field(&mut fields, "categoryRoot", "Category root", row.4);
    push_field(&mut fields, "categorySlug", "Category slug", row.5);
    push_field(
        &mut fields,
        "attributeCategory",
        "Attribute category",
        row.6,
    );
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
    let localized =
        load_localized_map(conn, "item_bases", &record_key).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "item-bases".to_string(),
        locale: locale.to_string(),
        source: String::new(),
        db_path: String::new(),
        entry_id: entry_id.to_string(),
        display_name,
        fields,
        localized,
    })
}

fn modifier_detail(
    locale: &str,
    entry_id: &str,
    conn: &Connection,
) -> Result<CatalogDevBrowseDetail, String> {
    let parts: Vec<&str> = entry_id.split('|').collect();
    if parts.len() != 4 {
        return Err(format!("invalid modifier entry id: {entry_id}"));
    }
    let category_slug = parts[0];
    let mod_families = parts[1];
    let tier_number: i64 = parts[2]
        .parse()
        .map_err(|_| "invalid modifier tier".to_string())?;
    let generation_type_id = parts[3];
    let mut stmt = conn
        .prepare(
            "SELECT group_name, category, source_type, source_title, generation_type,
                    tier, requirement_level, name, mod_text, tags, mod_families, spawn_no, source
             FROM modifiers
             WHERE category_slug = ?1 AND mod_families = ?2
               AND tier_number = ?3 AND generation_type_id = ?4
             LIMIT 1",
        )
        .map_err(|error| error.to_string())?;
    let row = stmt
        .query_row(
            params![category_slug, mod_families, tier_number, generation_type_id],
            |row| {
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
            },
        )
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
    let group_label = resolve_localized(conn, "modifiers", &record_key, "group", locale, &row.0)
        .map_err(|e| e.to_string())?;
    let category_label =
        resolve_localized(conn, "modifiers", &record_key, "category", locale, &row.1)
            .map_err(|e| e.to_string())?;
    let generation_type_label = resolve_localized(
        conn,
        "modifiers",
        &record_key,
        "generation_type",
        locale,
        &row.4,
    )
    .map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    push_field(&mut fields, "modFamilies", "Mod families", row.10);
    push_field(&mut fields, "group", "Group", group_label);
    push_field(&mut fields, "category", "Category", category_label);
    push_field(&mut fields, "sourceType", "Source type", row.2);
    push_field(&mut fields, "sourceTitle", "Source title", row.3);
    push_field(
        &mut fields,
        "generationType",
        "Generation type",
        generation_type_label,
    );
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
    let localized =
        load_localized_map(conn, "modifiers", &record_key).map_err(|e| e.to_string())?;
    Ok(CatalogDevBrowseDetail {
        domain: "modifiers".to_string(),
        locale: locale.to_string(),
        source: String::new(),
        db_path: String::new(),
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
    let source = normalize_source(request.source.as_deref())?;
    log::info!(
        target: "catalog-dev-rust-browse",
        "browse detail domain={} locale={} source={} id={}",
        request.domain,
        locale,
        source,
        request.entry_id
    );
    let (conn, db_path) = browse_db(source)?;
    let detail = match request.domain.as_str() {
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
    }?;
    Ok(attach_browse_source(detail, source, &db_path))
}
