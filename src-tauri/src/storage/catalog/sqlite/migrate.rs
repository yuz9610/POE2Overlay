use rusqlite::Connection;

use crate::storage::error::StorageError;

const SCHEMA_V2: i64 = 2;
const SCHEMA_V3: i64 = 3;

pub fn ensure_migrated(conn: &Connection) -> Result<(), StorageError> {
    ensure_v2(conn)?;
    ensure_v3(conn)?;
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
