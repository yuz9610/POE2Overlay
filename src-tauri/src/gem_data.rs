use serde::Serialize;
use serde_json::Value;

use crate::storage::{read_catalog_json, CatalogResource};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GemData {
    pub skill_gems: Value,
    pub support_gems: Value,
    pub lineage_support_gems: Value,
    pub spirit_gems: Value,
}

fn read_part(label: &str, resource: CatalogResource) -> Result<Value, Box<dyn std::error::Error>> {
    log::debug!(target: "overlay-rust-catalog", "loading {label}");
    let value = read_catalog_json(resource)?;
    log::debug!(target: "overlay-rust-catalog", "loaded {label}");
    Ok(value)
}

pub fn load() -> Result<GemData, Box<dyn std::error::Error>> {
    log::info!(target: "overlay-rust-catalog", "loading gem catalog (4 files)");
    let started = std::time::Instant::now();
    let result = (|| {
        Ok(GemData {
            skill_gems: read_part("skill_gems", CatalogResource::SkillGems)?,
            support_gems: read_part("support_gems", CatalogResource::SupportGems)?,
            lineage_support_gems: read_part(
                "lineage_support_gems",
                CatalogResource::LineageSupportGems,
            )?,
            spirit_gems: read_part("spirit_gems", CatalogResource::SpiritGems)?,
        })
    })();
    match &result {
        Ok(_) => log::info!(
            target: "overlay-rust-catalog",
            "gem catalog ready ({:.2}s)",
            started.elapsed().as_secs_f64()
        ),
        Err(error) => log::error!(
            target: "overlay-rust-catalog",
            "gem catalog failed ({:.2}s): {error}",
            started.elapsed().as_secs_f64()
        ),
    }
    result
}
