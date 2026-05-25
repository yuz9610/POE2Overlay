use std::time::SystemTime;

use crate::storage::error::StorageError;

use super::areas_model::AreasCatalog;

/// Loads the areas catalog.
pub trait AreasCatalogLoader: Send + Sync {
    fn load_areas_catalog(&self) -> Result<AreasCatalog, StorageError>;

    fn areas_catalog_modified(&self) -> Option<SystemTime>;
}
