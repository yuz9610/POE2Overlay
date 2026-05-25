//! SQLite backend for catalog data.

mod catalog_store;
mod db;
mod equipment_query;
mod import_catalog;
mod migrate;

pub use catalog_store::SqliteCatalogStore;
pub use db::CatalogDb;
pub use equipment_query::{best_modifier_tier, item_bases_for_pool, ItemBaseRow};
pub use import_catalog::{ensure_resource_imported, import_resource, import_resource_from_path};

use std::path::PathBuf;
use std::time::SystemTime;

use rusqlite::{params, Connection, OptionalExtension};

use crate::storage::catalog::areas_model::{
    AreaBook, AreaEntry, AreaMapReward, AreaSection, AreasCatalog, TownEntry,
};
use crate::storage::catalog::AreasCatalogLoader;
use crate::storage::error::StorageError;

#[derive(Debug, Clone)]
pub struct SqliteAreasCatalogLoader {
    db: CatalogDb,
}

impl SqliteAreasCatalogLoader {
    pub fn new(db_path: PathBuf) -> Self {
        Self {
            db: CatalogDb::new(db_path),
        }
    }

    pub fn default_path() -> PathBuf {
        CatalogDb::default_path()
    }

    fn connection(&self) -> Result<Connection, StorageError> {
        self.db.connection()
    }

    fn load_book(&self, conn: &Connection) -> Result<AreaBook, StorageError> {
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
                        name: localized_area_value(conn, &town_id, "name", &town_id)?,
                        default_hint: localized_area_value(conn, &town_id, "default_hint", "")?,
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
                let rewards = load_map_rewards(conn, &area_id)?;
                maps.push(AreaEntry {
                    name: localized_area_value(conn, &area_id, "name", &area_id)?,
                    hint: localized_area_value(conn, &area_id, "hint", "")?,
                    rewards,
                    town_hint: localized_area_value(conn, &area_id, "town_hint", "")?,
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

fn localized_area_value(
    conn: &Connection,
    record_key: &str,
    field: &str,
    fallback: &str,
) -> rusqlite::Result<String> {
    let value: Option<String> = conn
        .query_row(
            "SELECT value FROM catalog_localized_text
             WHERE resource = 'areas' AND record_key = ?1 AND field = ?2 AND locale = 'zh-TW'",
            params![record_key, field],
            |row| row.get(0),
        )
        .optional()?;
    Ok(value
        .filter(|text| !text.is_empty())
        .unwrap_or_else(|| fallback.to_string()))
}

fn area_reward_record_key(area_id: &str, sort_order: i64, reward_id: &str) -> String {
    format!("{area_id}|{sort_order}|{reward_id}")
}

fn load_map_rewards(conn: &Connection, area_id: &str) -> Result<Vec<AreaMapReward>, StorageError> {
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
            label: localized_area_value(conn, &record_key, "reward_label", &reward_id)?,
            text: localized_area_value(conn, &record_key, "reward_text", "")?,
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
        let book = self.load_book(&conn)?;
        Ok(AreasCatalog::from_book(book))
    }

    fn areas_catalog_modified(&self) -> Option<SystemTime> {
        std::fs::metadata(self.db.path())
            .ok()
            .and_then(|meta| meta.modified().ok())
    }
}
