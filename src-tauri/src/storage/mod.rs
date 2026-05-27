//! Storage layer split by migration scope.
//!
//! **Catalog** — game reference data in SQLite (`data/catalog.db`), produced by the Catalog Dev
//! pipeline.
//! **User JSON** — `settings`, `profile/*`, `build/*` use `fs` + `serde_json` in their modules.

mod catalog;
mod catalog_import_lock;
mod catalog_load;
mod error;

use std::sync::OnceLock;
use std::time::SystemTime;

use serde::de::DeserializeOwned;

pub use catalog::sqlite::{
    affix_template_overlap_score, attribute_code_rank,
    base_category_slug, best_modifier_tier, best_modifier_tier_for_category_slug,
    ensure_resource_imported, extract_attribute_code, import_resource, import_resource_from_path,
    item_bases_for_slugs, item_category_for_slug, modifier_lookup_level, read_modifier_rows,
    templatize_mod_text, ItemBaseRow, ModifierRow,
};
pub use catalog::{
    AreaBook, AreaMapReward, AreasCatalog, AreasCatalogLoader, CatalogDb, CatalogResource,
    CatalogStore, SqliteAreasCatalogLoader, SqliteCatalogStore,
};
pub use error::StorageError;

fn sqlite_areas_loader() -> &'static SqliteAreasCatalogLoader {
    static LOADER: OnceLock<SqliteAreasCatalogLoader> = OnceLock::new();
    LOADER.get_or_init(|| SqliteAreasCatalogLoader::new(SqliteAreasCatalogLoader::default_path()))
}

/// Apply a runtime locale to the shared areas loader. Returns the previous
/// locale value for diagnostic logging. Forces lazy init so the loader has
/// the right locale before any `read_areas_catalog()` call.
pub fn set_areas_loader_locale(locale: &str) -> String {
    sqlite_areas_loader().set_locale(locale)
}

/// Read the current runtime locale held by the shared areas loader.
pub fn areas_loader_locale() -> String {
    sqlite_areas_loader().current_locale()
}

fn sqlite_catalog_store() -> &'static SqliteCatalogStore {
    static STORE: OnceLock<SqliteCatalogStore> = OnceLock::new();
    STORE.get_or_init(|| SqliteCatalogStore::new(SqliteAreasCatalogLoader::default_path()))
}

/// Shared catalog DB path (areas + normalized catalog tables).
pub fn catalog_db() -> &'static CatalogDb {
    sqlite_catalog_store().db()
}

/// Active catalog backend for gems, modifiers, reminders, etc. (not merged areas).
pub fn catalog_store() -> &'static impl CatalogStore {
    sqlite_catalog_store()
}

fn areas_catalog_loader() -> &'static dyn AreasCatalogLoader {
    sqlite_areas_loader()
}

/// Areas catalog from `data/catalog.db`.
pub fn read_areas_catalog() -> Result<AreasCatalog, StorageError> {
    catalog_load::run_timed("areas_catalog", catalog_load::AREAS_CATALOG_TIMEOUT, || {
        areas_catalog_loader().load_areas_catalog()
    })
}

pub fn areas_catalog_modified() -> Option<SystemTime> {
    areas_catalog_loader().areas_catalog_modified()
}

/// Legacy JSON area re-import is intentionally disabled for catalog schema 1.0.
pub fn reimport_areas_catalog_from_json() -> Result<(), StorageError> {
    Err(StorageError::InvalidResource(
        "areas.json import is legacy; generate and publish data/catalog.db with Catalog Dev"
            .to_string(),
    ))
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
