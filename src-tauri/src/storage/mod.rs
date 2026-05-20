//! Storage layer split by migration scope.
//!
//! **Catalog** — game reference data via [`CatalogStore`] and merged areas via [`read_areas_catalog`].
//! **User JSON** — `settings`, `profile/*`, `build/*` use `fs` + `serde_json` in their modules.

mod catalog;
mod catalog_load;
mod error;

#[cfg(feature = "catalog-sqlite")]
use std::sync::OnceLock;
use std::time::SystemTime;

use serde::de::DeserializeOwned;

#[cfg(not(feature = "catalog-sqlite"))]
pub use catalog::category_norm::matches_category;
#[cfg(feature = "catalog-sqlite")]
pub use catalog::sqlite::{
    best_modifier_tier, ensure_resource_imported, item_bases_for_pool, ItemBaseRow,
};
#[cfg(not(feature = "catalog-sqlite"))]
pub use catalog::JsonAreasCatalogLoader;
pub use catalog::{
    AreaBook, AreaMapReward, AreasCatalog, AreasCatalogLoader, CatalogResource, CatalogStore,
};
pub use error::StorageError;

#[cfg(feature = "catalog-sqlite")]
use catalog::CatalogDb;

#[cfg(not(feature = "catalog-sqlite"))]
use catalog::json::JsonCatalogStore;

#[cfg(feature = "catalog-sqlite")]
use catalog::SqliteAreasCatalogLoader;

#[cfg(feature = "catalog-sqlite")]
use catalog::SqliteCatalogStore;

#[cfg(not(feature = "catalog-sqlite"))]
static JSON_CATALOG: JsonCatalogStore = JsonCatalogStore::new();

#[cfg(not(feature = "catalog-sqlite"))]
static JSON_AREAS: JsonAreasCatalogLoader = JsonAreasCatalogLoader;

#[cfg(feature = "catalog-sqlite")]
fn sqlite_areas_loader() -> &'static SqliteAreasCatalogLoader {
    static LOADER: OnceLock<SqliteAreasCatalogLoader> = OnceLock::new();
    LOADER.get_or_init(|| SqliteAreasCatalogLoader::new(SqliteAreasCatalogLoader::default_path()))
}

#[cfg(feature = "catalog-sqlite")]
fn sqlite_catalog_store() -> &'static SqliteCatalogStore {
    static STORE: OnceLock<SqliteCatalogStore> = OnceLock::new();
    STORE.get_or_init(|| SqliteCatalogStore::new(SqliteAreasCatalogLoader::default_path()))
}

/// Shared catalog DB path (areas + normalized catalog tables).
#[cfg(feature = "catalog-sqlite")]
pub fn catalog_db() -> &'static CatalogDb {
    sqlite_catalog_store().db()
}

/// Active catalog backend for gems, modifiers, etc. (not merged areas).
pub fn catalog_store() -> &'static impl CatalogStore {
    #[cfg(feature = "catalog-sqlite")]
    {
        sqlite_catalog_store()
    }
    #[cfg(not(feature = "catalog-sqlite"))]
    {
        &JSON_CATALOG
    }
}

fn areas_catalog_loader() -> &'static dyn AreasCatalogLoader {
    #[cfg(feature = "catalog-sqlite")]
    {
        sqlite_areas_loader()
    }
    #[cfg(not(feature = "catalog-sqlite"))]
    {
        &JSON_AREAS
    }
}

/// Merged `areas.json` + `season_rewards.json` (single catalog unit).
pub fn read_areas_catalog() -> Result<AreasCatalog, StorageError> {
    catalog_load::run_timed("areas_catalog", catalog_load::AREAS_CATALOG_TIMEOUT, || {
        areas_catalog_loader().load_areas_catalog()
    })
}

pub fn areas_catalog_modified() -> Option<SystemTime> {
    areas_catalog_loader().areas_catalog_modified()
}

pub fn read_catalog_json<T: DeserializeOwned + Send + 'static>(
    resource: CatalogResource,
) -> Result<T, StorageError> {
    let label = resource.label();
    catalog_load::run_timed(label, catalog_load::CATALOG_READ_TIMEOUT, move || {
        catalog_store().read_json(resource)
    })
}

#[allow(dead_code)]
pub fn read_catalog_json_optional<T: DeserializeOwned>(resource: CatalogResource) -> Option<T> {
    catalog_store().read_json_optional(resource)
}

#[allow(dead_code)]
pub fn catalog_modified_time(resource: CatalogResource) -> Option<SystemTime> {
    catalog_store().modified_time(resource)
}
