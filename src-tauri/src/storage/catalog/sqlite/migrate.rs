use rusqlite::Connection;

use crate::storage::error::StorageError;

const SCHEMA_V2: i64 = 2;
const SCHEMA_V3: i64 = 3;
const SCHEMA_V4: i64 = 4;
const SCHEMA_V5: i64 = 5;

pub fn ensure_migrated(conn: &Connection) -> Result<(), StorageError> {
    ensure_v2(conn)?;
    ensure_v3(conn)?;
    ensure_v4(conn)?;
    ensure_v5(conn)?;
    Ok(())
}

fn ensure_v2(conn: &Connection) -> Result<(), StorageError> {
    let version = current_version(conn);
    if version >= SCHEMA_V2 {
        return Ok(());
    }

    let _ = conn.execute("DROP TABLE IF EXISTS catalog_documents", []);

    if table_has_column(conn, "schema_version", "id").unwrap_or(false) {
        conn.execute(
            "INSERT OR REPLACE INTO schema_version (id, version) VALUES (1, ?1)",
            [SCHEMA_V2],
        )?;
    } else {
        let _ = conn.execute("DROP TABLE IF EXISTS schema_version", []);
        conn.execute(
            "CREATE TABLE schema_version (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                version INTEGER NOT NULL
            )",
            [],
        )?;
        conn.execute(
            "INSERT INTO schema_version (id, version) VALUES (1, ?1)",
            [SCHEMA_V2],
        )?;
    }

    log::info!(target: "overlay-rust-catalog", "catalog.db migrated to schema v{SCHEMA_V2}");
    Ok(())
}

fn ensure_v3(conn: &Connection) -> Result<(), StorageError> {
    if current_version(conn) >= SCHEMA_V3 {
        return Ok(());
    }

    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS catalog_localized_text (
            resource TEXT NOT NULL,
            record_key TEXT NOT NULL,
            field TEXT NOT NULL,
            locale TEXT NOT NULL,
            value TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (resource, record_key, field, locale)
        );
        CREATE INDEX IF NOT EXISTS idx_catalog_localized_resource
            ON catalog_localized_text (resource);",
    )?;

    conn.execute(
        "INSERT OR REPLACE INTO schema_version (id, version) VALUES (1, ?1)",
        [SCHEMA_V3],
    )?;

    log::info!(target: "overlay-rust-catalog", "catalog.db migrated to schema v{SCHEMA_V3}");
    Ok(())
}

fn ensure_v4(conn: &Connection) -> Result<(), StorageError> {
    if current_version(conn) >= SCHEMA_V4 {
        return Ok(());
    }

    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS catalog_area_sections (
            section_id TEXT PRIMARY KEY,
            sort_order INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS catalog_area_entries (
            area_id TEXT PRIMARY KEY,
            section_id TEXT NOT NULL REFERENCES catalog_area_sections (section_id) ON DELETE CASCADE,
            kind TEXT NOT NULL CHECK (kind IN ('town', 'map')),
            sort_order INTEGER NOT NULL,
            town_id TEXT NOT NULL DEFAULT '',
            pending INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS catalog_area_rewards (
            area_id TEXT NOT NULL REFERENCES catalog_area_entries (area_id) ON DELETE CASCADE,
            reward_id TEXT NOT NULL,
            sort_order INTEGER NOT NULL,
            priority TEXT NOT NULL DEFAULT '',
            tags_json TEXT NOT NULL DEFAULT '[]',
            PRIMARY KEY (area_id, reward_id)
        );
        CREATE INDEX IF NOT EXISTS idx_catalog_area_entries_section
            ON catalog_area_entries (section_id, sort_order);
        CREATE INDEX IF NOT EXISTS idx_catalog_area_entries_kind
            ON catalog_area_entries (kind);
        CREATE INDEX IF NOT EXISTS idx_catalog_area_rewards_area
            ON catalog_area_rewards (area_id, sort_order);",
    )?;

    conn.execute(
        "INSERT OR REPLACE INTO schema_version (id, version) VALUES (1, ?1)",
        [SCHEMA_V4],
    )?;

    log::info!(target: "overlay-rust-catalog", "catalog.db migrated to schema v{SCHEMA_V4}");
    Ok(())
}

fn ensure_v5(conn: &Connection) -> Result<(), StorageError> {
    if current_version(conn) >= SCHEMA_V5 {
        return Ok(());
    }

    conn.execute("DROP TABLE IF EXISTS catalog_area_rewards", [])?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS catalog_area_rewards (
            area_id TEXT NOT NULL REFERENCES catalog_area_entries (area_id) ON DELETE CASCADE,
            reward_id TEXT NOT NULL,
            sort_order INTEGER NOT NULL,
            priority TEXT NOT NULL DEFAULT '',
            tags_json TEXT NOT NULL DEFAULT '[]',
            PRIMARY KEY (area_id, sort_order)
        );
        CREATE INDEX IF NOT EXISTS idx_catalog_area_rewards_area
            ON catalog_area_rewards (area_id, sort_order);",
    )?;

    conn.execute(
        "INSERT OR REPLACE INTO schema_version (id, version) VALUES (1, ?1)",
        [SCHEMA_V5],
    )?;

    log::info!(target: "overlay-rust-catalog", "catalog.db migrated to schema v{SCHEMA_V5}");
    Ok(())
}

fn current_version(conn: &Connection) -> i64 {
    if table_has_column(conn, "schema_version", "id").unwrap_or(false) {
        return conn
            .query_row(
                "SELECT version FROM schema_version WHERE id = 1",
                [],
                |row| row.get(0),
            )
            .unwrap_or(0);
    }
    conn.query_row(
        "SELECT version FROM schema_version ORDER BY rowid LIMIT 1",
        [],
        |row| row.get(0),
    )
    .unwrap_or(0)
}

fn table_has_column(conn: &Connection, table: &str, column: &str) -> Result<bool, StorageError> {
    let sql = format!("PRAGMA table_info({table})");
    let mut stmt = conn.prepare(&sql)?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let name: String = row.get(1)?;
        if name == column {
            return Ok(true);
        }
    }
    Ok(false)
}
