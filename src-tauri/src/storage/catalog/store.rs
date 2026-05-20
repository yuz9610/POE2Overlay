use std::time::SystemTime;

use serde::de::DeserializeOwned;

use super::resource::CatalogResource;
use crate::storage::error::StorageError;

/// Catalog backend. Implementations: JSON today ([`super::json::JsonCatalogStore`]); SQLite later.
pub trait CatalogStore: Send + Sync {
    fn read_json<T: DeserializeOwned>(&self, resource: CatalogResource) -> Result<T, StorageError>;

    fn read_json_optional<T: DeserializeOwned>(&self, resource: CatalogResource) -> Option<T> {
        self.read_json(resource).ok()
    }

    fn modified_time(&self, resource: CatalogResource) -> Option<SystemTime>;
}
