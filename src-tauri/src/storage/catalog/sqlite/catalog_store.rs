//! SQLite backend for skills, item bases, and modifiers.

use std::fs;
use std::time::SystemTime;

use rusqlite::{params, Connection, OptionalExtension};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};

use super::db::CatalogDb;
use super::import_catalog::ensure_resource_imported;
use crate::storage::areas_loader_locale;
use crate::storage::catalog::json::JsonCatalogStore;
use crate::storage::catalog::resource::CatalogResource;
use crate::storage::catalog::store::CatalogStore;
use crate::storage::error::StorageError;

#[derive(Debug, Clone)]
pub struct SqliteCatalogStore {
    db: CatalogDb,
}

impl SqliteCatalogStore {
    pub fn new(db_path: std::path::PathBuf) -> Self {
        Self {
            db: CatalogDb::new(db_path),
        }
    }

    pub fn db(&self) -> &CatalogDb {
        &self.db
    }

    fn read_resource_json<T: DeserializeOwned>(
        &self,
        resource: CatalogResource,
    ) -> Result<T, StorageError> {
        ensure_resource_imported(&self.db, resource)?;
        let conn = self.db.connection()?;
        let value = match resource {
            CatalogResource::SkillGems
            | CatalogResource::SupportGems
            | CatalogResource::LineageSupportGems
            | CatalogResource::SpiritGems => read_gems_json(&conn, resource.label())?,
            CatalogResource::ItemBases => read_item_bases_json(&conn)?,
            CatalogResource::Modifiers => read_modifiers_json(&conn)?,
            CatalogResource::FlaskReminders => {
                read_reminder_book_json(&conn, "flask_reminders", read_flask_reminders_json)?
            }
            CatalogResource::GemReminders => {
                read_reminder_book_json(&conn, "gem_reminders", read_gem_reminders_json)?
            }
        };
        serde_json::from_value(value).map_err(StorageError::from)
    }
}

fn read_reminder_book_json(
    conn: &Connection,
    resource: &str,
    read_rows: fn(&Connection) -> Result<Value, StorageError>,
) -> Result<Value, StorageError> {
    let source: String = conn
        .query_row(
            "SELECT source_json FROM reminder_sources WHERE resource = ?1",
            params![resource],
            |row| row.get(0),
        )
        .unwrap_or_else(|_| "{}".to_string());
    let source_value: Value =
        serde_json::from_str(&source).unwrap_or(Value::Object(Default::default()));
    Ok(json!({
        "source": source_value,
        "reminders": read_rows(conn)?,
    }))
}

fn read_flask_reminders_json(conn: &Connection) -> Result<Value, StorageError> {
    let mut stmt =
        conn.prepare("SELECT level, life_flask, mana_flask FROM flask_reminders ORDER BY level")?;
    let rows = stmt.query_map([], |row| {
        Ok(json!({
            "level": row.get::<_, i64>(0)?,
            "lifeFlask": row.get::<_, String>(1)?,
            "manaFlask": row.get::<_, String>(2)?,
        }))
    })?;
    Ok(Value::Array(rows.filter_map(Result::ok).collect()))
}

fn read_gem_reminders_json(conn: &Connection) -> Result<Value, StorageError> {
    let mut stmt = conn
        .prepare("SELECT req_level, skill_level, message FROM gem_reminders ORDER BY req_level")?;
    let rows = stmt.query_map([], |row| {
        Ok(json!({
            "reqLevel": row.get::<_, i64>(0)?,
            "skillLevel": row.get::<_, i64>(1)?,
            "message": row.get::<_, String>(2)?,
        }))
    })?;
    Ok(Value::Array(rows.filter_map(Result::ok).collect()))
}

fn read_gems_json(conn: &Connection, resource: &str) -> Result<Value, StorageError> {
    let locale = areas_loader_locale();
    let mut stmt = conn.prepare(
        "SELECT gem_class, source_page, slug, name, cut_level, raw_tags, source_url,
                support_requirement_text, support_required_strength, support_required_dexterity,
                support_required_intelligence, reservation_text, reservation_spirit,
                extra_reservation_text, extra_reservation_spirit
         FROM gems WHERE resource = ?1 ORDER BY rowid",
    )?;
    let rows = stmt.query_map(params![resource], |row| {
        let slug = row.get::<_, String>(2)?;
        let name = row.get::<_, String>(3)?;
        let raw_tags = row.get::<_, String>(5)?;
        let support_requirement = row.get::<_, String>(7)?;
        Ok(json!({
            "gem_class": row.get::<_, String>(0)?,
            "source_page": row.get::<_, String>(1)?,
            "slug": slug,
            "name": localized_value(conn, resource, &slug, "name", &locale, &name)?,
            "cut_level": row.get::<_, Option<i64>>(4)?,
            "raw_tags": localized_value(conn, resource, &slug, "raw_tags", &locale, &raw_tags)?,
            "source_url": row.get::<_, String>(6)?,
            "support_requirement_text": localized_value(
                conn,
                resource,
                &slug,
                "support_requirement_text",
                &locale,
                &support_requirement,
            )?,
            "support_required_strength": row.get::<_, i64>(8)?,
            "support_required_dexterity": row.get::<_, i64>(9)?,
            "support_required_intelligence": row.get::<_, i64>(10)?,
            "reservation_text": row.get::<_, String>(11)?,
            "reservation_spirit": row.get::<_, i64>(12)?,
            "extra_reservation_text": row.get::<_, String>(13)?,
            "extra_reservation_spirit": row.get::<_, i64>(14)?,
        }))
    })?;
    Ok(Value::Array(rows.filter_map(Result::ok).collect()))
}

fn read_item_bases_json(conn: &Connection) -> Result<Value, StorageError> {
    let locale = areas_loader_locale();
    let mut stmt = conn.prepare(
        "SELECT group_name, category, category_slug, name, requirement_level,
                requirement_strength, requirement_dexterity, requirement_intelligence,
                attribute_code, attribute_category, item_slug, source
         FROM item_bases ORDER BY rowid",
    )?;
    let rows = stmt.query_map([], |row| {
        let group = row.get::<_, String>(0)?;
        let category = row.get::<_, String>(1)?;
        let name = row.get::<_, String>(3)?;
        let item_slug = row.get::<_, String>(10)?;
        Ok(json!({
            "group": localized_value(conn, "item_bases", &item_slug, "group", &locale, &group)?,
            "category": localized_value(
                conn,
                "item_bases",
                &item_slug,
                "category",
                &locale,
                &category,
            )?,
            "category_slug": row.get::<_, String>(2)?,
            "name": localized_value(conn, "item_bases", &item_slug, "name", &locale, &name)?,
            "requirement_level": row.get::<_, i64>(4)?,
            "requirement_strength": row.get::<_, i64>(5)?,
            "requirement_dexterity": row.get::<_, i64>(6)?,
            "requirement_intelligence": row.get::<_, i64>(7)?,
            "attribute_code": row.get::<_, String>(8)?,
            "attribute_category": row.get::<_, String>(9)?,
            "item_slug": item_slug,
            "source": row.get::<_, String>(11)?,
        }))
    })?;
    Ok(Value::Array(rows.filter_map(Result::ok).collect()))
}

fn read_modifiers_json(conn: &Connection) -> Result<Value, StorageError> {
    let locale = areas_loader_locale();
    let mut stmt = conn.prepare(
        "SELECT group_name, category, category_slug, source_type, source_title,
                generation_type_id, generation_type, tier, tier_number, requirement_level,
                name, mod_text, tags, mod_families, spawn_no, source
         FROM modifiers ORDER BY id",
    )?;
    let rows = stmt.query_map([], |row| {
        let group = row.get::<_, String>(0)?;
        let category = row.get::<_, String>(1)?;
        let category_slug = row.get::<_, String>(2)?;
        let generation_type_id = row.get::<_, String>(5)?;
        let generation_type = row.get::<_, String>(6)?;
        let tier_number = row.get::<_, i64>(8)?;
        let name = row.get::<_, String>(10)?;
        let mod_text = row.get::<_, String>(11)?;
        let mod_families = row.get::<_, String>(13)?;
        let record_key = modifier_record_key(
            &category_slug,
            &mod_families,
            tier_number,
            &generation_type_id,
        );
        Ok(json!({
            "group": localized_value(conn, "modifiers", &record_key, "group", &locale, &group)?,
            "category": localized_value(
                conn,
                "modifiers",
                &record_key,
                "category",
                &locale,
                &category,
            )?,
            "category_slug": category_slug,
            "source_type": row.get::<_, String>(3)?,
            "source_title": row.get::<_, String>(4)?,
            "generation_type_id": generation_type_id,
            "generation_type": generation_type,
            "tier": row.get::<_, String>(7)?,
            "tier_number": tier_number,
            "requirement_level": row.get::<_, i64>(9)?,
            "name": localized_value(conn, "modifiers", &record_key, "name", &locale, &name)?,
            "mod_text": localized_value(conn, "modifiers", &record_key, "mod_text", &locale, &mod_text)?,
            "tags": row.get::<_, String>(12)?,
            "mod_families": mod_families,
            "spawn_no": row.get::<_, String>(14)?,
            "source": row.get::<_, String>(15)?,
        }))
    })?;
    Ok(Value::Array(rows.filter_map(Result::ok).collect()))
}

fn localized_value(
    conn: &Connection,
    resource: &str,
    record_key: &str,
    field: &str,
    locale: &str,
    fallback: &str,
) -> rusqlite::Result<String> {
    for candidate in [locale, "zh-TW", "zh-CN", "en"] {
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM catalog_localized_text
                 WHERE resource = ?1 AND record_key = ?2 AND field = ?3 AND locale = ?4",
                params![resource, record_key, field, candidate],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(text) = value {
            if !text.is_empty() {
                if candidate != locale {
                    log::trace!(
                        target: "overlay-rust-catalog",
                        "localized_value fallback resource={} record={} field={} requested={} chain_hit={}",
                        resource,
                        record_key,
                        field,
                        locale,
                        candidate
                    );
                }
                return Ok(text);
            }
        }
    }
    Ok(fallback.to_string())
}

fn modifier_record_key(
    category_slug: &str,
    mod_families: &str,
    tier_number: i64,
    generation_type_id: &str,
) -> String {
    format!("{category_slug}|{mod_families}|{tier_number}|{generation_type_id}")
}

impl CatalogStore for SqliteCatalogStore {
    fn read_json<T: DeserializeOwned>(&self, resource: CatalogResource) -> Result<T, StorageError> {
        if resource.sqlite_backed() {
            log::debug!(
                target: "overlay-rust-catalog",
                "reading {} from sqlite {}",
                resource.label(),
                self.db.path().display()
            );
            return self.read_resource_json(resource);
        }
        JsonCatalogStore.read_json(resource)
    }

    fn modified_time(&self, resource: CatalogResource) -> Option<SystemTime> {
        let json_store = JsonCatalogStore;
        if resource.sqlite_backed() {
            json_store.modified_time(resource).or_else(|| {
                fs::metadata(self.db.path())
                    .ok()
                    .and_then(|meta| meta.modified().ok())
            })
        } else {
            json_store.modified_time(resource)
        }
    }
}
