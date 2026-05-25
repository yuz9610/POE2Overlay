//! Import catalog JSON into normalized SQLite tables.

use std::fs;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;

use super::db::CatalogDb;
use crate::storage::catalog::category_norm::{category_root, normalize_category};
use crate::storage::catalog::json::JsonCatalogStore;
use crate::storage::catalog::resource::CatalogResource;
use crate::storage::error::StorageError;

pub fn ensure_resource_imported(
    db: &CatalogDb,
    resource: CatalogResource,
) -> Result<(), StorageError> {
    if !resource.sqlite_backed() {
        return Ok(());
    }
    if needs_import(db, resource)? {
        import_resource(db, resource)?;
    }
    Ok(())
}

pub fn needs_import(db: &CatalogDb, resource: CatalogResource) -> Result<bool, StorageError> {
    if !matches!(
        resource,
        CatalogResource::FlaskReminders | CatalogResource::GemReminders
    ) {
        return Ok(false);
    }
    let path = JsonCatalogStore::resolve_path(resource)?;
    if !path.is_file() {
        return Ok(false);
    }
    let Some(json_mtime) = fs::metadata(&path)
        .ok()
        .and_then(|meta| meta.modified().ok())
    else {
        return Ok(stored_mtime(db, resource)?.is_none());
    };
    let Some(stored) = stored_mtime(db, resource)? else {
        return Ok(true);
    };
    Ok(system_time_millis(json_mtime) > stored)
}

pub fn import_resource(db: &CatalogDb, resource: CatalogResource) -> Result<(), StorageError> {
    if !matches!(
        resource,
        CatalogResource::FlaskReminders | CatalogResource::GemReminders
    ) {
        return Err(StorageError::InvalidResource(format!(
            "{} is catalog.db-only in schema 1.0; import from an explicit Catalog Dev staging path",
            resource.label()
        )));
    }
    let path = JsonCatalogStore::resolve_path(resource)?;
    import_resource_from_path(db, resource, &path)
}

pub fn import_resource_from_path(
    db: &CatalogDb,
    resource: CatalogResource,
    path: &std::path::Path,
) -> Result<(), StorageError> {
    crate::storage::catalog_import_lock::with_catalog_import_lock(|| {
        import_resource_from_path_unlocked(db, resource, path)
    })
}

fn import_resource_from_path_unlocked(
    db: &CatalogDb,
    resource: CatalogResource,
    path: &std::path::Path,
) -> Result<(), StorageError> {
    if !path.is_file() {
        return Err(StorageError::NotFound {
            resource: resource.label().to_string(),
            path: Some(path.to_path_buf()),
        });
    }
    let raw = fs::read_to_string(path)?;
    let content = strip_bom(&raw);
    let document: Value = serde_json::from_str(content)?;
    let (rows, staging_v3) = parse_import_rows(&document, resource)?;

    let source_mtime = fs::metadata(path)
        .ok()
        .and_then(|meta| meta.modified().ok())
        .map(system_time_millis)
        .unwrap_or(0);

    let mut conn = db.connection()?;
    let tx = conn.transaction()?;
    let row_count = match resource {
        CatalogResource::SkillGems
        | CatalogResource::SupportGems
        | CatalogResource::LineageSupportGems
        | CatalogResource::SpiritGems => import_gems(&tx, resource.label(), rows, staging_v3)?,
        CatalogResource::ItemBases => import_item_bases(&tx, rows, staging_v3)?,
        CatalogResource::Modifiers => import_modifiers(&tx, rows, staging_v3)?,
        CatalogResource::FlaskReminders => {
            import_flask_reminders(&tx, resource.label(), &document)?
        }
        CatalogResource::GemReminders => import_gem_reminders(&tx, resource.label(), &document)?,
    };

    tx.execute(
        "INSERT INTO catalog_imports (resource, source_mtime, row_count)
         VALUES (?1, ?2, ?3)
         ON CONFLICT(resource) DO UPDATE SET
           source_mtime = excluded.source_mtime,
           row_count = excluded.row_count",
        params![resource.label(), source_mtime, row_count],
    )?;
    tx.commit()?;

    log::info!(
        target: "overlay-rust-catalog",
        "imported {} ({} rows) into {}",
        resource.label(),
        row_count,
        db.path().display()
    );
    Ok(())
}

fn parse_import_rows(
    document: &Value,
    resource: CatalogResource,
) -> Result<(&[Value], bool), StorageError> {
    if let Some(rows) = document.as_array() {
        return Ok((rows, false));
    }
    let Some(obj) = document.as_object() else {
        return Err(StorageError::InvalidResource(format!(
            "{}: expected JSON array or schemaVersion envelope",
            resource.label()
        )));
    };
    let version = obj
        .get("schemaVersion")
        .and_then(Value::as_i64)
        .unwrap_or(2);
    if version >= 3 {
        let rows = obj.get("rows").and_then(Value::as_array).ok_or_else(|| {
            StorageError::InvalidResource(format!(
                "{}: schemaVersion 3 document missing rows array",
                resource.label()
            ))
        })?;
        return Ok((rows, true));
    }
    Err(StorageError::InvalidResource(format!(
        "{}: unsupported schemaVersion {version}",
        resource.label()
    )))
}

fn clear_localized_resource(conn: &Connection, resource: &str) -> Result<(), StorageError> {
    conn.execute(
        "DELETE FROM catalog_localized_text WHERE resource = ?1",
        params![resource],
    )?;
    Ok(())
}

fn import_localized_fields(
    conn: &Connection,
    resource: &str,
    record_key: &str,
    row: &Value,
    fields: &[(&str, &str)],
) -> Result<(), StorageError> {
    for (json_key, storage_field) in fields {
        let Some(localized) = row.get(json_key) else {
            continue;
        };
        let Some(values) = localized.get("values").and_then(Value::as_object) else {
            continue;
        };
        for (locale, value) in values {
            let text = value.as_str().unwrap_or_default();
            conn.execute(
                "INSERT INTO catalog_localized_text (resource, record_key, field, locale, value)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(resource, record_key, field, locale) DO UPDATE SET
                   value = excluded.value",
                params![resource, record_key, storage_field, locale, text],
            )?;
        }
    }
    Ok(())
}

fn import_gems(
    conn: &Connection,
    resource: &str,
    rows: &[Value],
    staging_v3: bool,
) -> Result<i64, StorageError> {
    conn.execute("DELETE FROM gems WHERE resource = ?1", params![resource])?;
    if staging_v3 {
        clear_localized_resource(conn, resource)?;
    }
    let mut stmt = conn.prepare(
        "INSERT INTO gems (
            resource, slug, gem_class, source_page, name, cut_level, raw_tags, source_url,
            support_requirement_text, support_required_strength, support_required_dexterity,
            support_required_intelligence, reservation_text, reservation_spirit,
            extra_reservation_text, extra_reservation_spirit
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
    )?;
    for row in rows {
        let slug = str_field(row, "slug");
        stmt.execute(params![
            resource,
            slug,
            str_field(row, "gem_class"),
            str_field(row, "source_page"),
            str_field(row, "name"),
            opt_i64(row, "cut_level"),
            str_field(row, "raw_tags"),
            str_field(row, "source_url"),
            str_field(row, "support_requirement_text"),
            i64_field(row, "support_required_strength"),
            i64_field(row, "support_required_dexterity"),
            i64_field(row, "support_required_intelligence"),
            str_field(row, "reservation_text"),
            i64_field(row, "reservation_spirit"),
            str_field(row, "extra_reservation_text"),
            i64_field(row, "extra_reservation_spirit"),
        ])?;
        if staging_v3 && !slug.is_empty() {
            import_localized_fields(
                conn,
                resource,
                slug,
                row,
                &[
                    ("displayName", "name"),
                    ("rawTags", "raw_tags"),
                    ("supportRequirement", "support_requirement_text"),
                ],
            )?;
        }
    }
    Ok(rows.len() as i64)
}

fn import_item_bases(
    conn: &Connection,
    rows: &[Value],
    staging_v3: bool,
) -> Result<i64, StorageError> {
    conn.execute("DELETE FROM item_bases", [])?;
    if staging_v3 {
        clear_localized_resource(conn, "item_bases")?;
    }
    let mut stmt = conn.prepare(
        "INSERT INTO item_bases (
            name, group_name, category, category_norm, category_root, category_slug,
            attribute_category, attribute_category_norm, attribute_category_root,
            attribute_code, requirement_level, requirement_strength, requirement_dexterity,
            requirement_intelligence, item_slug, source
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
    )?;
    for row in rows {
        let category = str_field(row, "category");
        let attribute_category = str_field(row, "attribute_category");
        let item_slug = str_field(row, "item_slug");
        stmt.execute(params![
            str_field(row, "name"),
            str_field(row, "group"),
            category,
            normalize_category(category),
            category_root(category),
            str_field(row, "category_slug"),
            attribute_category,
            normalize_category(attribute_category),
            category_root(attribute_category),
            str_field(row, "attribute_code"),
            i64_field(row, "requirement_level"),
            i64_field(row, "requirement_strength"),
            i64_field(row, "requirement_dexterity"),
            i64_field(row, "requirement_intelligence"),
            item_slug,
            str_field(row, "source"),
        ])?;
        if staging_v3 && !item_slug.is_empty() {
            import_localized_fields(
                conn,
                "item_bases",
                item_slug,
                row,
                &[
                    ("displayName", "name"),
                    ("groupName", "group"),
                    ("categoryName", "category"),
                ],
            )?;
        }
    }
    Ok(rows.len() as i64)
}

fn modifier_record_key(row: &Value) -> String {
    // category_slug 必須納入 key，因為同一個 (mod_families, tier_number, generation_type_id)
    // 在 poe2db 會跨多個 category_slug 出現（同 affix 可掛多種裝備），collide 後
    // catalog_localized_text 會被 ON CONFLICT 覆寫，導致 Catalog Dev browse 樹折錯。
    format!(
        "{}|{}|{}|{}",
        str_field(row, "category_slug"),
        str_field(row, "mod_families"),
        i64_field(row, "tier_number"),
        str_field(row, "generation_type_id")
    )
}

fn import_modifiers(
    conn: &Connection,
    rows: &[Value],
    staging_v3: bool,
) -> Result<i64, StorageError> {
    conn.execute("DELETE FROM modifier_families", [])?;
    conn.execute("DELETE FROM modifiers", [])?;
    if staging_v3 {
        clear_localized_resource(conn, "modifiers")?;
    }
    let mut mod_stmt = conn.prepare(
        "INSERT INTO modifiers (
            group_name, category, category_norm, category_root, category_slug,
            source_type, source_title, generation_type, generation_type_id,
            tier, tier_number, requirement_level, name, mod_text, tags,
            mod_families, spawn_no, source
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
    )?;
    let mut family_stmt =
        conn.prepare("INSERT INTO modifier_families (modifier_id, family) VALUES (?1, ?2)")?;

    for row in rows {
        let category = str_field(row, "category");
        mod_stmt.execute(params![
            str_field(row, "group"),
            category,
            normalize_category(category),
            category_root(category),
            str_field(row, "category_slug"),
            str_field(row, "source_type"),
            str_field(row, "source_title"),
            str_field(row, "generation_type"),
            str_field(row, "generation_type_id"),
            str_field(row, "tier"),
            i64_field(row, "tier_number"),
            i64_field(row, "requirement_level"),
            str_field(row, "name"),
            str_field(row, "mod_text"),
            str_field(row, "tags"),
            str_field(row, "mod_families"),
            str_field(row, "spawn_no"),
            str_field(row, "source"),
        ])?;
        let modifier_id = conn.last_insert_rowid();
        for family in str_field(row, "mod_families").split(',') {
            let family = family.trim();
            if !family.is_empty() {
                family_stmt.execute(params![modifier_id, family])?;
            }
        }
        if staging_v3 {
            let record_key = modifier_record_key(row);
            import_localized_fields(
                conn,
                "modifiers",
                &record_key,
                row,
                &[
                    ("displayName", "name"),
                    ("modText", "mod_text"),
                    ("groupName", "group"),
                    ("categoryName", "category"),
                    ("generationType", "generation_type"),
                ],
            )?;
        }
    }
    Ok(rows.len() as i64)
}

fn import_flask_reminders(
    conn: &Connection,
    resource: &str,
    document: &Value,
) -> Result<i64, StorageError> {
    let reminders = document
        .get("reminders")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            StorageError::InvalidResource(format!("{resource}: expected reminders array"))
        })?;
    let source = document
        .get("source")
        .cloned()
        .unwrap_or(Value::Object(Default::default()));
    import_reminder_source(conn, resource, &source)?;

    conn.execute("DELETE FROM flask_reminders", [])?;
    let mut stmt = conn.prepare(
        "INSERT INTO flask_reminders (level, life_flask, mana_flask) VALUES (?1, ?2, ?3)",
    )?;
    for row in reminders {
        stmt.execute(params![
            i64_field(row, "level"),
            str_field(row, "lifeFlask"),
            str_field(row, "manaFlask"),
        ])?;
    }
    Ok(reminders.len() as i64)
}

fn import_gem_reminders(
    conn: &Connection,
    resource: &str,
    document: &Value,
) -> Result<i64, StorageError> {
    let reminders = document
        .get("reminders")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            StorageError::InvalidResource(format!("{resource}: expected reminders array"))
        })?;
    let source = document
        .get("source")
        .cloned()
        .unwrap_or(Value::Object(Default::default()));
    import_reminder_source(conn, resource, &source)?;

    conn.execute("DELETE FROM gem_reminders", [])?;
    let mut stmt = conn.prepare(
        "INSERT INTO gem_reminders (req_level, skill_level, message) VALUES (?1, ?2, ?3)",
    )?;
    for row in reminders {
        stmt.execute(params![
            i64_field(row, "reqLevel"),
            i64_field(row, "skillLevel"),
            str_field(row, "message"),
        ])?;
    }
    Ok(reminders.len() as i64)
}

fn import_reminder_source(
    conn: &Connection,
    resource: &str,
    source: &Value,
) -> Result<(), StorageError> {
    let source_json = serde_json::to_string(source)?;
    conn.execute(
        "INSERT INTO reminder_sources (resource, source_json)
         VALUES (?1, ?2)
         ON CONFLICT(resource) DO UPDATE SET source_json = excluded.source_json",
        params![resource, source_json],
    )?;
    Ok(())
}

fn stored_mtime(db: &CatalogDb, resource: CatalogResource) -> Result<Option<i64>, StorageError> {
    let conn = db.connection()?;
    conn.query_row(
        "SELECT source_mtime FROM catalog_imports WHERE resource = ?1",
        params![resource.label()],
        |row| row.get(0),
    )
    .optional()
    .map_err(StorageError::from)
}

fn strip_bom(raw: &str) -> &str {
    raw.trim_start_matches('\u{feff}')
}

fn str_field<'a>(value: &'a Value, field: &str) -> &'a str {
    value.get(field).and_then(Value::as_str).unwrap_or_default()
}

fn i64_field(value: &Value, field: &str) -> i64 {
    value.get(field).and_then(Value::as_i64).unwrap_or(0)
}

fn opt_i64(value: &Value, field: &str) -> Option<i64> {
    value.get(field).and_then(Value::as_i64)
}

fn system_time_millis(time: SystemTime) -> i64 {
    time.duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}
