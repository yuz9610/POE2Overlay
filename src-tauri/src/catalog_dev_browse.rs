//! Catalog Dev read-only browse over pipeline `catalog.db`.

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::catalog_pipeline_util::catalog_candidate_db_path;
use crate::storage::catalog_db;
use crate::storage::templatize_mod_text;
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

/// Compact representation of a templated modifier leaf — one bucket of rows
/// that all collapse to the same `(category_slug, source_type, generation_type_id,
/// templatize(mod_text))` key. The representative row is used to build the
/// catalog dev entry id so the existing 4-segment id format (and the detail
/// loader's `parse` step) stay backwards compatible.
struct ModifierBucket {
    representative_record_key: String,
    template: String,
    group_label: String,
    group_section_id: String,
    category_label: String,
    source_generation_label: String,
    min_tier: i64,
    max_tier: i64,
    min_level: i64,
    max_level: i64,
}

/// Localized label for a modifier `source_type` (`normal` / `essence` /
/// `perfect_essence` / `desecrated`). `catalog_localized_text` does not store
/// these labels because the source pipeline only stores the raw token, so the
/// mapping is hard-coded here and mirrored in BD Manager i18n bundles.
fn source_type_label(source_type: &str, locale: &str) -> String {
    match (locale, source_type) {
        ("zh-TW", "normal") => "基礎",
        ("zh-TW", "essence") => "精髓",
        ("zh-TW", "perfect_essence") => "EssencePerfect 精髓",
        ("zh-TW", "desecrated") => "褻瀆詞綴",
        ("zh-CN", "normal") => "基础",
        ("zh-CN", "essence") => "精髓",
        ("zh-CN", "perfect_essence") => "EssencePerfect 精髓",
        ("zh-CN", "desecrated") => "亵渎词缀",
        (_, "normal") => "Normal",
        (_, "essence") => "Essence",
        (_, "perfect_essence") => "Perfect Essence",
        (_, "desecrated") => "Desecrated",
        _ => return source_type.to_string(),
    }
    .to_string()
}

fn browse_modifiers(locale: &str, conn: &Connection) -> Result<Vec<CatalogDevBrowseEntry>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT mod_families, tier_number, generation_type_id, group_name, category,
                    category_slug,
                    generation_type, name, mod_text, source_type, requirement_level
             FROM modifiers
             ORDER BY group_name, category, source_type, generation_type_id, tier_number, mod_families",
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
                row.get::<_, String>(9)?,
                row.get::<_, i64>(10)?,
            ))
        })
        .map_err(|error| error.to_string())?;

    // Aggregate rows into "詞綴" buckets. Bucket key uses the raw DB mod_text
    // template (locale-stable) so the bucket layout is independent of locale.
    // The representative row's `record_key` (lowest tier_number due to ORDER BY)
    // is reused as `entry.id`, keeping the 4-segment id format and the existing
    // detail loader parser backwards compatible.
    let mut buckets: std::collections::HashMap<(String, String, String, String), ModifierBucket> =
        std::collections::HashMap::new();
    let mut bucket_order: Vec<(String, String, String, String)> = Vec::new();
    // Per-call histograms kept at debug post-I032-04 follow-up 7 (the
    // empty-picker regression is fixed; bump back to info if BD Manager
    // ever shows empty buckets again so the two sides can be compared).
    let mut row_count = 0usize;
    let mut cdev_source_hist: HashMap<String, usize> = HashMap::new();
    let mut cdev_gen_id_hist: HashMap<String, usize> = HashMap::new();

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
            source_type,
            requirement_level,
        ) = row.map_err(|error| error.to_string())?;

        row_count += 1;
        let bucket_key = |value: &str| -> String {
            if value.is_empty() {
                "<empty>".to_string()
            } else {
                value.to_string()
            }
        };
        *cdev_source_hist
            .entry(bucket_key(&source_type))
            .or_insert(0) += 1;
        *cdev_gen_id_hist
            .entry(bucket_key(&generation_type_id))
            .or_insert(0) += 1;

        let raw_template = templatize_mod_text(&legacy_mod_text);
        let key = (
            category_slug.clone(),
            source_type.clone(),
            generation_type_id.clone(),
            raw_template,
        );

        if let Some(existing) = buckets.get_mut(&key) {
            // SQL ORDER BY tier_number ASC means the first row we saw is the
            // representative; subsequent rows only widen tier / level ranges.
            if tier_number < existing.min_tier {
                existing.min_tier = tier_number;
            }
            if tier_number > existing.max_tier {
                existing.max_tier = tier_number;
            }
            if requirement_level < existing.min_level {
                existing.min_level = requirement_level;
            }
            if requirement_level > existing.max_level {
                existing.max_level = requirement_level;
            }
            continue;
        }

        // First row of a new bucket → resolve all i18n labels once.
        let record_key = modifier_record_key(
            &category_slug,
            &mod_families,
            tier_number,
            &generation_type_id,
        );
        let display_mod_text = resolve_localized(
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
        let template_label = templatize_mod_text(&display_mod_text);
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
        let source_label = source_type_label(&source_type, locale);
        // 4-layer tree: group → category → "{source} {gen}" → templated leaf.
        // The leaf itself is the entry button (display_name = template_label);
        // we do NOT add a 5th tree level for the template because each bucket
        // collapses to a single entry, so an extra collapse layer is noise.
        let source_generation_label = format!("{source_label} {generation_label}");

        // `display_mod_text` is intentionally consumed only via `template_label`
        // — the detail loader re-resolves the localized text from the
        // representative row, so storing it on the bucket would be redundant.
        let _ = display_mod_text;
        let _ = source_type;

        bucket_order.push(key.clone());
        buckets.insert(
            key,
            ModifierBucket {
                representative_record_key: record_key,
                template: template_label,
                group_label,
                group_section_id: group_name,
                category_label,
                source_generation_label,
                min_tier: tier_number,
                max_tier: tier_number,
                min_level: requirement_level,
                max_level: requirement_level,
            },
        );
    }

    // Stable in-section sort: keep buckets grouped per (category, source, gen),
    // and within that, sort alphabetically by template label so the leaf order
    // is deterministic and doesn't drift when poe2db tier numbering shifts.
    let bucket_count = buckets.len();
    let mut entries: Vec<CatalogDevBrowseEntry> = bucket_order
        .into_iter()
        .map(|key| {
            let b = buckets.remove(&key).expect("bucket missing in order");
            let tier_range = if b.min_tier == b.max_tier {
                format!("T{}", b.min_tier)
            } else {
                format!("T{}-T{}", b.min_tier, b.max_tier)
            };
            let level_range = if b.min_level == b.max_level {
                format!("lvl {}", b.min_level)
            } else {
                format!("lvl {}-{}", b.min_level, b.max_level)
            };
            CatalogDevBrowseEntry {
                id: b.representative_record_key,
                display_name: b.template.clone(),
                section_id: Some(b.group_section_id),
                section_label: Some(b.group_label.clone()),
                group_path: vec![b.group_label, b.category_label, b.source_generation_label],
                subtitle: Some(format!("{tier_range} · {level_range}")),
                // Sort key: by min_level DESC inside each section (the tree
                // groups by `group_path`, so the level ordering only matters
                // for siblings within the same `{source} {gen}` node).
                order: -b.min_level,
                is_town: false,
                pending: false,
            }
        })
        .collect();

    // Final sort: group_path first (ascending) keeps existing tree shape stable
    // regardless of SQL row order; then by `order` (which already encodes
    // `-min_level`) so highest-level templates surface first; finally by
    // display_name for total determinism. The frontend itself groups by
    // group_path so this is a within-tree ordering.
    entries.sort_by(|a, b| {
        a.group_path
            .cmp(&b.group_path)
            .then(a.order.cmp(&b.order))
            .then(a.display_name.cmp(&b.display_name))
    });
    log::debug!(
        target: "catalog-dev-rust-browse",
        "browse_modifiers summary total_rows={} buckets={} entries={} source_type_hist={:?} gen_id_hist={:?}",
        row_count,
        bucket_count,
        entries.len(),
        cdev_source_hist,
        cdev_gen_id_hist,
    );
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
    let representative_mod_families = parts[1];
    let representative_tier_number: i64 = parts[2]
        .parse()
        .map_err(|_| "invalid modifier tier".to_string())?;
    let generation_type_id = parts[3];

    // Step 1 — load the representative row referenced by the entry id so we
    // can extract the canonical mod_text (and from it, the bucket template).
    // This row also supplies the i18n-resolvable group/category/source values.
    let mut head_stmt = conn
        .prepare(
            "SELECT group_name, category, source_type, source_title, generation_type,
                    requirement_level, mod_text
             FROM modifiers
             WHERE category_slug = ?1 AND mod_families = ?2
               AND tier_number = ?3 AND generation_type_id = ?4
             LIMIT 1",
        )
        .map_err(|error| error.to_string())?;
    let head = head_stmt
        .query_row(
            params![
                category_slug,
                representative_mod_families,
                representative_tier_number,
                generation_type_id
            ],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, i64>(5)?,
                    row.get::<_, String>(6)?,
                ))
            },
        )
        .map_err(|error| error.to_string())?;
    let (
        group_name,
        category,
        source_type_raw,
        source_title,
        generation_type,
        _representative_level,
        representative_mod_text,
    ) = head;

    let record_key = entry_id.to_string();
    let template = templatize_mod_text(&representative_mod_text);
    let display_name = resolve_localized(
        conn,
        "modifiers",
        &record_key,
        "mod_text",
        locale,
        &representative_mod_text,
    )
    .map_err(|e| e.to_string())?;
    let template_display_label = templatize_mod_text(&display_name);
    let group_label =
        resolve_localized(conn, "modifiers", &record_key, "group", locale, &group_name)
            .map_err(|e| e.to_string())?;
    let category_label = resolve_localized(
        conn,
        "modifiers",
        &record_key,
        "category",
        locale,
        &category,
    )
    .map_err(|e| e.to_string())?;
    let generation_type_label = resolve_localized(
        conn,
        "modifiers",
        &record_key,
        "generation_type",
        locale,
        &generation_type,
    )
    .map_err(|e| e.to_string())?;
    let source_type_localized = source_type_label(&source_type_raw, locale);

    // Step 2 — load every row in the same template bucket (same item category,
    // same source_type, same generation_type, same templated mod_text) so the
    // detail view can render the full tier ladder for this "詞綴".
    let mut all_stmt = conn
        .prepare(
            "SELECT tier_number, tier, mod_text, requirement_level, mod_families, name,
                    tags, spawn_no
             FROM modifiers
             WHERE category_slug = ?1 AND source_type = ?2 AND generation_type_id = ?3
             ORDER BY tier_number, mod_families",
        )
        .map_err(|error| error.to_string())?;
    let row_iter = all_stmt
        .query_map(
            params![category_slug, source_type_raw, generation_type_id],
            |row| {
                Ok((
                    row.get::<_, i64>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                    row.get::<_, String>(7)?,
                ))
            },
        )
        .map_err(|error| error.to_string())?;

    struct TierRow {
        tier_number: i64,
        tier: String,
        mod_text: String,
        requirement_level: i64,
        mod_families: String,
        name: String,
        tags: String,
        spawn_no: String,
    }
    let mut tiers: Vec<TierRow> = Vec::new();
    for row in row_iter {
        let (tier_number, tier, mod_text, requirement_level, mod_families, name, tags, spawn_no) =
            row.map_err(|error| error.to_string())?;
        if templatize_mod_text(&mod_text) != template {
            continue;
        }
        tiers.push(TierRow {
            tier_number,
            tier,
            mod_text,
            requirement_level,
            mod_families,
            name,
            tags,
            spawn_no,
        });
    }

    let min_tier = tiers.iter().map(|r| r.tier_number).min().unwrap_or(0);
    let max_tier = tiers.iter().map(|r| r.tier_number).max().unwrap_or(0);
    let min_level = tiers.iter().map(|r| r.requirement_level).min().unwrap_or(0);
    let max_level = tiers.iter().map(|r| r.requirement_level).max().unwrap_or(0);
    let tier_count = tiers.len();
    // Mod families inside a single template bucket are usually one but can be
    // several (e.g. "WeaponDamageTypePrefix" + "WeaponSpellDamagePrefix" both
    // expanding to the same templated text). Surface the set for diagnostics.
    let mut family_set: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
    let mut tag_set: std::collections::BTreeSet<String> = std::collections::BTreeSet::new();
    for r in &tiers {
        if !r.mod_families.is_empty() {
            family_set.insert(r.mod_families.clone());
        }
        for tag in r.tags.split(',') {
            let trimmed = tag.trim();
            if !trimmed.is_empty() {
                tag_set.insert(trimmed.to_string());
            }
        }
    }

    let mut fields = Vec::new();
    push_field(&mut fields, "template", "Template", template_display_label);
    push_field(&mut fields, "group", "Group", group_label);
    push_field(&mut fields, "category", "Category", category_label);
    push_field(
        &mut fields,
        "sourceType",
        "Source type",
        source_type_localized,
    );
    if !source_title.is_empty() {
        push_field(&mut fields, "sourceTitle", "Source title", source_title);
    }
    push_field(
        &mut fields,
        "generationType",
        "Generation type",
        generation_type_label,
    );
    push_field(
        &mut fields,
        "tierRange",
        "Tier range",
        if min_tier == max_tier {
            format!("T{min_tier}")
        } else {
            format!("T{min_tier}-T{max_tier}")
        },
    );
    push_field(
        &mut fields,
        "levelRange",
        "Level range",
        if min_level == max_level {
            min_level.to_string()
        } else {
            format!("{min_level}-{max_level}")
        },
    );
    push_field(
        &mut fields,
        "tierCount",
        "Tier count",
        tier_count.to_string(),
    );
    if !family_set.is_empty() {
        push_field(
            &mut fields,
            "modFamilies",
            "Mod families",
            family_set.into_iter().collect::<Vec<_>>().join(", "),
        );
    }
    if !tag_set.is_empty() {
        push_field(
            &mut fields,
            "tags",
            "Tags",
            tag_set.into_iter().collect::<Vec<_>>().join(", "),
        );
    }

    // Tier ladder: one field per row, key = `tierN`, label = `T{n} · lvl {L}`,
    // value = the actual rolled-range mod_text so dev users can see how each
    // tier instantiates the template.
    for r in &tiers {
        let key = format!("tier{}", r.tier_number);
        let label = format!("T{} · lvl {}", r.tier_number, r.requirement_level);
        let value = if r.mod_text.is_empty() {
            r.name.clone()
        } else {
            r.mod_text.clone()
        };
        let mut value_full = value;
        if !r.tier.is_empty() {
            value_full = format!("{value_full}  ({})", r.tier);
        }
        if !r.spawn_no.is_empty() {
            value_full = format!("{value_full}  [spawn={}]", r.spawn_no);
        }
        push_field(&mut fields, &key, &label, value_full);
    }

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn source_type_label_returns_localized_strings() {
        assert_eq!(source_type_label("normal", "zh-TW"), "基礎");
        assert_eq!(source_type_label("essence", "zh-TW"), "精髓");
        assert_eq!(
            source_type_label("perfect_essence", "zh-TW"),
            "EssencePerfect 精髓"
        );
        // I032-04 follow-up 2 fixup: poe2db calls this category "褻瀆詞綴",
        // not "增幅" (which is the in-game amplification mechanic and was a
        // mistranslation of `desecrated` in the first pass).
        assert_eq!(source_type_label("desecrated", "zh-TW"), "褻瀆詞綴");

        assert_eq!(source_type_label("normal", "zh-CN"), "基础");
        assert_eq!(source_type_label("desecrated", "zh-CN"), "亵渎词缀");

        assert_eq!(source_type_label("normal", "en"), "Normal");
        assert_eq!(source_type_label("essence", "en"), "Essence");
        assert_eq!(
            source_type_label("perfect_essence", "en"),
            "Perfect Essence"
        );
        assert_eq!(source_type_label("desecrated", "en"), "Desecrated");
    }

    #[test]
    fn source_type_label_falls_back_for_unknown_source() {
        assert_eq!(source_type_label("future_source", "zh-TW"), "future_source");
        assert_eq!(source_type_label("", "en"), "");
    }

    #[test]
    fn templatize_collapses_zh_tw_ranges_to_hash() {
        // Real samples copied from `catalog.db` mod_text column (zh-TW).
        // Both the `+(150-164)` style and the bare `(28-30)%` style must
        // collapse to a single `#` so different tiers converge.
        assert_eq!(templatize_mod_text("+(150-164) 最大魔力"), "+# 最大魔力");
        assert_eq!(
            templatize_mod_text("獲得相當於傷害 (28-30)% 的額外火焰傷害"),
            "獲得相當於傷害 #% 的額外火焰傷害"
        );
        assert_eq!(
            templatize_mod_text("(105-119)% 法術傷害提高"),
            "#% 法術傷害提高"
        );
    }

    #[test]
    fn templatize_collapses_english_ranges_to_hash() {
        assert_eq!(
            templatize_mod_text("Adds (1-2) to (3-4) Cold Damage"),
            "Adds # to # Cold Damage"
        );
        assert_eq!(
            templatize_mod_text("(105-119)% increased Spell Damage"),
            "#% increased Spell Damage"
        );
    }

    #[test]
    fn templatize_collapses_bare_numbers_too() {
        // Some tiers have already-rolled single-value affixes (no parens).
        // Those must still collapse so a single-roll bucket lines up with
        // its range-rolled siblings.
        assert_eq!(
            templatize_mod_text("+25 to maximum Mana"),
            "+# to maximum Mana"
        );
        assert_eq!(templatize_mod_text("0.5% Life Regen"), "#% Life Regen");
    }

    #[test]
    fn templatize_is_idempotent_and_leaves_non_numeric_parens_alone() {
        // Running twice must produce the same string — `#` is not a digit so
        // the second pass becomes a no-op.
        let once = templatize_mod_text("Adds (1-2) to (3-4) Cold Damage");
        assert_eq!(templatize_mod_text(&once), once);

        // Non-numeric parens (e.g. flavour text) must survive untouched.
        assert_eq!(
            templatize_mod_text("(only one tier) bonus"),
            "(only one tier) bonus"
        );
    }

    #[test]
    fn templatize_buckets_the_user_examples_to_distinct_templates() {
        // Sanity check against the user's list of 11 wand prefixes — each
        // sample text must produce a unique template.
        use std::collections::HashSet;
        let samples = [
            "+(150-164) 最大魔力",
            "(105-119)% 法術傷害提高",
            "(20-23)% 法術傷害提高，+(30-39) 最大魔力",
            "(28-30)% 火焰傷害提高",
            "(28-30)% 冰冷傷害提高",
            "(28-30)% 閃電傷害提高",
            "(28-30)% 混沌傷害提高",
            "(28-30)% 法術物理傷害提高",
            "獲得相當於傷害 (28-30)% 的額外火焰傷害",
            "獲得相當於傷害 (28-30)% 的額外冰冷傷害",
            "獲得相當於傷害 (28-30)% 的額外閃電傷害",
        ];
        let templates: HashSet<String> = samples.iter().map(|s| templatize_mod_text(s)).collect();
        assert_eq!(
            templates.len(),
            samples.len(),
            "expected each wand-prefix sample to produce its own template, got {templates:?}"
        );
    }
}
