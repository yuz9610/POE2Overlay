use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::Connection;

use super::migrate;
use crate::paths;
use crate::storage::error::StorageError;

const SCHEMA: &str = include_str!("schema.sql");

#[derive(Debug, Clone)]
pub struct CatalogDb {
    db_path: PathBuf,
}

impl CatalogDb {
    pub fn new(db_path: PathBuf) -> Self {
        Self { db_path }
    }

    pub fn default_path() -> PathBuf {
        paths::data_dir().join("catalog.db")
    }

    pub fn path(&self) -> &Path {
        &self.db_path
    }

    pub fn connection(&self) -> Result<Connection, StorageError> {
        if let Some(parent) = self.db_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(&self.db_path)?;
        // Parallel lazy imports (Overlay + BD Manager) can contend on the same file.
        conn.busy_timeout(std::time::Duration::from_secs(60))?;
        conn.execute_batch(SCHEMA)?;
        migrate::ensure_migrated(&conn)?;
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        Ok(conn)
    }
}
