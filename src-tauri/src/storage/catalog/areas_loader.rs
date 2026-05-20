use std::collections::HashMap;
use std::fs;
use std::time::SystemTime;

use crate::paths;
use crate::storage::error::StorageError;

use super::areas_model::{AreaBook, AreasCatalog};

/// Loads the merged areas catalog (areas.json + season_rewards.json).
pub trait AreasCatalogLoader: Send + Sync {
    fn load_areas_catalog(&self) -> Result<AreasCatalog, StorageError>;

    fn areas_catalog_modified(&self) -> Option<SystemTime>;
}

#[derive(Debug, Clone, Copy, Default)]
pub struct JsonAreasCatalogLoader;

impl JsonAreasCatalogLoader {
    fn strip_bom(raw: &str) -> &str {
        raw.trim_start_matches('\u{feff}')
    }

    fn read_areas_book() -> Result<AreaBook, StorageError> {
        let path = paths::areas_file().ok_or_else(|| StorageError::NotFound {
            resource: "areas".to_string(),
            path: None,
        })?;
        let raw = fs::read_to_string(&path)?;
        Ok(serde_json::from_str(Self::strip_bom(&raw))?)
    }

    fn read_season_sidecar() -> Option<HashMap<String, String>> {
        let path = paths::season_rewards_file()?;
        let raw = fs::read_to_string(path).ok()?;
        serde_json::from_str(Self::strip_bom(&raw)).ok()
    }
}

impl AreasCatalogLoader for JsonAreasCatalogLoader {
    fn load_areas_catalog(&self) -> Result<AreasCatalog, StorageError> {
        let book = Self::read_areas_book()?;
        let sidecar = Self::read_season_sidecar();
        Ok(AreasCatalog::from_book_and_sidecar(book, sidecar))
    }

    fn areas_catalog_modified(&self) -> Option<SystemTime> {
        let areas = paths::areas_file().and_then(|p| fs::metadata(p).ok()?.modified().ok());
        let season =
            paths::season_rewards_file().and_then(|p| fs::metadata(p).ok()?.modified().ok());
        match (areas, season) {
            (Some(a), Some(s)) => Some(a.max(s)),
            (Some(a), None) => Some(a),
            (None, Some(s)) => Some(s),
            (None, None) => None,
        }
    }
}
