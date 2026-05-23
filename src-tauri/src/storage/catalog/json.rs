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
            CatalogResource::SkillGems => paths::data_dir()
                .join("skills")
                .join("poe2_skill_gems_tw.json"),
            CatalogResource::SupportGems => paths::data_dir()
                .join("skills")
                .join("poe2_support_gems_tw.json"),
            CatalogResource::LineageSupportGems => paths::data_dir()
                .join("skills")
                .join("poe2_lineage_support_gems_tw.json"),
            CatalogResource::SpiritGems => paths::data_dir()
                .join("skills")
                .join("poe2_spirit_gems_tw.json"),
            CatalogResource::ItemBases => paths::data_dir().join("poe2_item_bases_tw.json"),
            CatalogResource::Modifiers => paths::data_dir().join("poe2_modifiers_tw.json"),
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
