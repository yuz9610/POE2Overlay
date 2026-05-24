//! Serialize catalog.db imports so parallel IPC reads cannot leave a partial DB.

use std::sync::{Mutex, MutexGuard, OnceLock};

use super::error::StorageError;

static CATALOG_IMPORT_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn lock() -> Result<MutexGuard<'static, ()>, StorageError> {
    let mutex = CATALOG_IMPORT_LOCK.get_or_init(|| Mutex::new(()));
    mutex.lock().map_err(|error| {
        StorageError::InvalidResource(format!("catalog import lock poisoned: {error}"))
    })
}

pub fn with_catalog_import_lock<T>(
    f: impl FnOnce() -> Result<T, StorageError>,
) -> Result<T, StorageError> {
    let _guard = lock()?;
    f()
}
