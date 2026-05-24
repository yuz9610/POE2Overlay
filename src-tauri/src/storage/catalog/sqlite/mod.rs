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

use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::time::SystemTime;

use rusqlite::{params, Connection};

use crate::storage::catalog::areas_loader::JsonAreasCatalogLoader;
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

    fn needs_import(&self) -> Result<bool, StorageError> {
        if !self.db.path().is_file() {
            return Ok(true);
        }
        let Some(json_mtime) = JsonAreasCatalogLoader.areas_catalog_modified() else {
            return Ok(false);
        };
        let db_mtime = fs::metadata(self.db.path())
            .ok()
            .and_then(|m| m.modified().ok());
        Ok(db_mtime.map(|db| json_mtime > db).unwrap_or(true))
    }

    pub fn import_from_json_files(&self) -> Result<(), StorageError> {
        let catalog = JsonAreasCatalogLoader.load_areas_catalog()?;
        self.import_catalog(&catalog)
    }

    pub fn import_catalog(&self, catalog: &AreasCatalog) -> Result<(), StorageError> {
        crate::storage::catalog_import_lock::with_catalog_import_lock(|| {
            self.import_catalog_unlocked(catalog)
        })
    }

    fn import_catalog_unlocked(&self, catalog: &AreasCatalog) -> Result<(), StorageError> {
        let mut conn = self.connection()?;
        let tx = conn.transaction()?;

        tx.execute("DELETE FROM area_map_rewards", [])?;
        tx.execute("DELETE FROM area_maps", [])?;
        tx.execute("DELETE FROM area_towns", [])?;
        tx.execute("DELETE FROM area_sections", [])?;

        let mut imported_maps = HashSet::new();

        for (section_index, section) in catalog.book.sections.iter().enumerate() {
            tx.execute(
                "INSERT INTO area_sections (name, sort_order) VALUES (?1, ?2)",
                params![section.name, section_index as i64],
            )?;
            let section_id = tx.last_insert_rowid();

            tx.execute(
                "INSERT INTO area_towns (name, section_id, default_hint, season_reward)
                 VALUES (?1, ?2, ?3, ?4)",
                params![section.town.name, section_id, section.town.default_hint, ""],
            )?;

            for entry in &section.maps {
                if !imported_maps.insert(entry.name.clone()) {
                    log::warn!(
                        target: "overlay-rust-catalog",
                        "skip duplicate map {} in section {} during import",
                        entry.name,
                        section.name
                    );
                    continue;
                }
                tx.execute(
                    "INSERT INTO area_maps (name, section_id, town_name, hint, town_hint, season_reward)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![
                        entry.name,
                        section_id,
                        section.town.name,
                        entry.hint,
                        entry.town_hint,
                        ""
                    ],
                )?;
                for (reward_index, reward) in entry.rewards.iter().enumerate() {
                    tx.execute(
                        "INSERT INTO area_map_rewards (map_name, sort_order, label, text, priority)
                         VALUES (?1, ?2, ?3, ?4, ?5)",
                        params![
                            entry.name,
                            reward_index as i64,
                            reward.label,
                            reward.text,
                            reward.priority
                        ],
                    )?;
                }
            }
        }

        tx.commit()?;
        log::info!(
            target: "overlay-rust-catalog",
            "imported areas catalog into {}",
            self.db.path().display()
        );
        Ok(())
    }

    fn load_book(&self, conn: &Connection) -> Result<AreaBook, StorageError> {
        let mut sections = Vec::new();
        let mut stmt =
            conn.prepare("SELECT id, name FROM area_sections ORDER BY sort_order, id")?;
        let section_rows = stmt.query_map([], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, String>(1)?))
        })?;

        for section_row in section_rows {
            let (section_id, section_name) = section_row?;
            let town = conn.query_row(
                "SELECT name, default_hint FROM area_towns WHERE section_id = ?1",
                params![section_id],
                |row| {
                    Ok(TownEntry {
                        name: row.get(0)?,
                        default_hint: row.get(1)?,
                    })
                },
            )?;

            let mut maps = Vec::new();
            let mut map_stmt = conn.prepare(
                "SELECT name, hint, town_hint FROM area_maps
                 WHERE section_id = ?1 ORDER BY rowid",
            )?;
            let map_rows = map_stmt.query_map(params![section_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                ))
            })?;

            for map_row in map_rows {
                let (name, hint, town_hint) = map_row?;
                let rewards = load_map_rewards(conn, &name)?;
                maps.push(AreaEntry {
                    name,
                    hint,
                    rewards,
                    town_hint,
                });
            }

            sections.push(AreaSection {
                name: section_name,
                town,
                maps,
            });
        }

        Ok(AreaBook { sections })
    }
}

fn load_map_rewards(conn: &Connection, map_name: &str) -> Result<Vec<AreaMapReward>, StorageError> {
    let mut rewards = Vec::new();
    let mut stmt = conn.prepare(
        "SELECT label, text, priority FROM area_map_rewards
         WHERE map_name = ?1 ORDER BY sort_order, id",
    )?;
    for row in stmt.query_map(params![map_name], |row| {
        Ok(AreaMapReward {
            label: row.get(0)?,
            text: row.get(1)?,
            priority: row.get(2)?,
        })
    })? {
        rewards.push(row?);
    }
    Ok(rewards)
}

impl AreasCatalogLoader for SqliteAreasCatalogLoader {
    fn load_areas_catalog(&self) -> Result<AreasCatalog, StorageError> {
        if self.needs_import()? {
            self.import_from_json_files()?;
        }
        let conn = self.connection()?;
        let book = self.load_book(&conn)?;
        Ok(AreasCatalog::from_book(book))
    }

    fn areas_catalog_modified(&self) -> Option<SystemTime> {
        // Hot reload must track areas.json, not catalog.db (DB only updates after import).
        JsonAreasCatalogLoader.areas_catalog_modified()
    }
}
