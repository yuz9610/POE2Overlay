//! SQLite backend for catalog data.

mod catalog_store;
mod db;
mod equipment_query;
mod import_catalog;
mod migrate;
mod modifier_query;

pub use catalog_store::SqliteCatalogStore;
pub use db::CatalogDb;
pub use equipment_query::{
    best_modifier_tier, best_modifier_tier_for_category_slug, item_bases_for_slugs,
    item_category_for_slug, modifier_lookup_level, ItemBaseRow,
};
pub use modifier_query::affix_template_overlap_score;
pub use import_catalog::{ensure_resource_imported, import_resource, import_resource_from_path};
pub use modifier_query::{
    attribute_code_rank, base_category_slug, extract_attribute_code, read_modifier_rows,
    templatize_mod_text, ModifierRow,
};

use std::path::PathBuf;
use std::sync::RwLock;
use std::time::SystemTime;

use rusqlite::{params, Connection, OptionalExtension};

use crate::storage::catalog::areas_model::{
    AreaBook, AreaEntry, AreaMapReward, AreaSection, AreasCatalog, TownEntry,
};
use crate::storage::catalog::AreasCatalogLoader;
use crate::storage::error::StorageError;
use crate::sync_util::{rw_read, rw_write};

const DEFAULT_LOCALE: &str = "zh-TW";

/// Areas loader for `catalog.db`. Holds runtime locale behind an `RwLock`
/// so that locale changes from the Settings panel can be applied without
/// rebuilding the loader instance held by the shared `OnceLock`.
#[derive(Debug)]
pub struct SqliteAreasCatalogLoader {
    db: CatalogDb,
    locale: RwLock<String>,
}

impl SqliteAreasCatalogLoader {
    pub fn new(db_path: PathBuf) -> Self {
        Self::with_locale(db_path, DEFAULT_LOCALE)
    }

    pub fn with_locale(db_path: PathBuf, locale: impl Into<String>) -> Self {
        let locale_value = locale.into();
        let normalized = if locale_value.is_empty() {
            DEFAULT_LOCALE.to_string()
        } else {
            locale_value
        };
        log::info!(
            target: "overlay-rust-storage",
            "SqliteAreasCatalogLoader::new locale={}",
            normalized
        );
        Self {
            db: CatalogDb::new(db_path),
            locale: RwLock::new(normalized),
        }
    }

    pub fn default_path() -> PathBuf {
        CatalogDb::default_path()
    }

    pub fn current_locale(&self) -> String {
        rw_read(&self.locale).clone()
    }

    /// Update runtime locale; returns previous value (for log diagnostics).
    /// Logs at `info` only on real change; no-op (same value, e.g. startup
    /// re-apply when settings already match the default) is logged at `debug`
    /// so the info channel stays a faithful audit trail of locale changes.
    pub fn set_locale(&self, locale: &str) -> String {
        let normalized = if locale.is_empty() {
            DEFAULT_LOCALE.to_string()
        } else {
            locale.to_string()
        };
        let mut guard = rw_write(&self.locale);
        let previous = std::mem::replace(&mut *guard, normalized.clone());
        if previous == normalized {
            log::debug!(
                target: "overlay-rust-storage",
                "set_locale noop value={}",
                normalized
            );
        } else {
            log::info!(
                target: "overlay-rust-storage",
                "AppSettings.locale changed {} -> {}",
                previous,
                normalized
            );
        }
        previous
    }

    fn connection(&self) -> Result<Connection, StorageError> {
        self.db.connection()
    }

    fn load_book(&self, conn: &Connection, locale: &str) -> Result<AreaBook, StorageError> {
        let mut sections = Vec::new();
        let mut stmt = conn.prepare(
            "SELECT section_id FROM catalog_area_sections ORDER BY sort_order, section_id",
        )?;
        let section_rows = stmt.query_map([], |row| row.get::<_, String>(0))?;

        for section_row in section_rows {
            let section_id = section_row?;
            let town = conn.query_row(
                "SELECT area_id FROM catalog_area_entries
                 WHERE section_id = ?1 AND kind = 'town'
                 ORDER BY sort_order, area_id
                 LIMIT 1",
                params![section_id],
                |row| {
                    let town_id = row.get::<_, String>(0)?;
                    Ok(TownEntry {
                        name: localized_area_value(conn, &town_id, "name", locale, &town_id)?,
                        default_hint: localized_area_value(
                            conn,
                            &town_id,
                            "default_hint",
                            locale,
                            "",
                        )?,
                        stable_id: town_id,
                    })
                },
            )?;

            let mut maps = Vec::new();
            let mut map_stmt = conn.prepare(
                "SELECT area_id FROM catalog_area_entries
                 WHERE section_id = ?1 AND kind = 'map'
                 ORDER BY sort_order, area_id",
            )?;
            let map_rows =
                map_stmt.query_map(params![section_id], |row| row.get::<_, String>(0))?;

            for map_row in map_rows {
                let area_id = map_row?;
                let rewards = load_map_rewards(conn, &area_id, locale)?;
                maps.push(AreaEntry {
                    name: localized_area_value(conn, &area_id, "name", locale, &area_id)?,
                    hint: localized_area_value(conn, &area_id, "hint", locale, "")?,
                    rewards,
                    town_hint: localized_area_value(conn, &area_id, "town_hint", locale, "")?,
                    stable_id: area_id,
                });
            }

            sections.push(AreaSection {
                name: section_id,
                town,
                maps,
            });
        }

        Ok(AreaBook { sections })
    }
}

/// Look up a localized field from `catalog_localized_text` for the `areas`
/// resource, applying the standard fallback chain
/// `[locale, "zh-TW", "zh-CN", "en"]`. Returns `fallback` when no row matches.
fn localized_area_value(
    conn: &Connection,
    record_key: &str,
    field: &str,
    locale: &str,
    fallback: &str,
) -> rusqlite::Result<String> {
    for candidate in [locale, "zh-TW", "zh-CN", "en"] {
        let value: Option<String> = conn
            .query_row(
                "SELECT value FROM catalog_localized_text
                 WHERE resource = 'areas' AND record_key = ?1 AND field = ?2 AND locale = ?3",
                params![record_key, field, candidate],
                |row| row.get(0),
            )
            .optional()?;
        if let Some(text) = value {
            if !text.is_empty() {
                if candidate != locale {
                    // I030-04 Accept downgrade: per-row trace; raise to debug
                    // temporarily when diagnosing a specific fallback issue.
                    log::trace!(
                        target: "overlay-rust-storage",
                        "localized_area_value fallback record={} field={} requested={} chain_hit={}",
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

fn area_reward_record_key(area_id: &str, sort_order: i64, reward_id: &str) -> String {
    format!("{area_id}|{sort_order}|{reward_id}")
}

fn load_map_rewards(
    conn: &Connection,
    area_id: &str,
    locale: &str,
) -> Result<Vec<AreaMapReward>, StorageError> {
    let mut rewards = Vec::new();
    let mut stmt = conn.prepare(
        "SELECT reward_id, sort_order, priority FROM catalog_area_rewards
         WHERE area_id = ?1 ORDER BY sort_order, reward_id",
    )?;
    for row in stmt.query_map(params![area_id], |row| {
        let reward_id = row.get::<_, String>(0)?;
        let sort_order = row.get::<_, i64>(1)?;
        let record_key = area_reward_record_key(area_id, sort_order, &reward_id);
        Ok(AreaMapReward {
            label: localized_area_value(conn, &record_key, "reward_label", locale, &reward_id)?,
            text: localized_area_value(conn, &record_key, "reward_text", locale, "")?,
            priority: row.get(2)?,
        })
    })? {
        rewards.push(row?);
    }
    Ok(rewards)
}

impl AreasCatalogLoader for SqliteAreasCatalogLoader {
    fn load_areas_catalog(&self) -> Result<AreasCatalog, StorageError> {
        if !self.db.path().is_file() {
            return Err(StorageError::NotFound {
                resource: "catalog.db".to_string(),
                path: Some(self.db.path().to_path_buf()),
            });
        }
        let conn = self.connection()?;
        let locale = self.current_locale();
        let book = self.load_book(&conn, &locale)?;
        Ok(AreasCatalog::from_book(book))
    }

    fn areas_catalog_modified(&self) -> Option<SystemTime> {
        std::fs::metadata(self.db.path())
            .ok()
            .and_then(|meta| meta.modified().ok())
    }
}
