use std::fs;
use std::path::PathBuf;
use std::time::SystemTime;

use serde::de::DeserializeOwned;

use crate::paths;
use crate::storage::error::StorageError;

use super::resource::CatalogResource;
use super::store::CatalogStore;

#[derive(Debug, Clone, Copy, Default)]
pub struct JsonCatalogStore;

impl JsonCatalogStore {
    #[allow(dead_code)]
    pub const fn new() -> Self {
        Self
    }
}

impl JsonCatalogStore {
    fn strip_bom(raw: &str) -> &str {
        raw.trim_start_matches('\u{feff}')
    }

    pub(crate) fn resolve_path(resource: CatalogResource) -> Result<PathBuf, StorageError> {
        let path = match resource {
            CatalogResource::FlaskReminders => paths::data_file("flask_reminders.json")
                .ok_or_else(|| StorageError::NotFound {
                    resource: resource.label().to_string(),
                    path: None,
                })?,
            CatalogResource::GemReminders => {
                paths::data_file("gem_reminders.json").ok_or_else(|| StorageError::NotFound {
                    resource: resource.label().to_string(),
                    path: None,
                })?
            }
            CatalogResource::SkillGems
            | CatalogResource::SupportGems
            | CatalogResource::LineageSupportGems
            | CatalogResource::SpiritGems
            | CatalogResource::ItemBases
            | CatalogResource::Modifiers => {
                return Err(StorageError::InvalidResource(format!(
                    "{} is catalog.db-only in schema 1.0; use Catalog Dev pipeline staging data",
                    resource.label()
                )));
            }
        };
        Ok(path)
    }
}

impl CatalogStore for JsonCatalogStore {
    fn read_json<T: DeserializeOwned>(&self, resource: CatalogResource) -> Result<T, StorageError> {
        let path = Self::resolve_path(resource)?;
        if !path.is_file() {
            log::error!(
                target: "overlay-rust-catalog",
                "{} missing: {}",
                resource.label(),
                path.display()
            );
            return Err(StorageError::NotFound {
                resource: resource.label().to_string(),
                path: Some(path),
            });
        }
        log::debug!(
            target: "overlay-rust-catalog",
            "reading {} from {}",
            resource.label(),
            path.display()
        );
        let raw = fs::read_to_string(&path)?;
        Ok(serde_json::from_str(Self::strip_bom(&raw))?)
    }

    fn modified_time(&self, resource: CatalogResource) -> Option<SystemTime> {
        let path = Self::resolve_path(resource).ok()?;
        fs::metadata(path).ok()?.modified().ok()
    }
}
