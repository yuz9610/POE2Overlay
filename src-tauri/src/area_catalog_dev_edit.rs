use serde::Deserialize;

use crate::area_hints::{AreaEvent, AreaHints};
use crate::collection_tasks::CollectionTaskTracker;
use crate::settings;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaCatalogDevEditRequest {
    pub mode: String,
    pub current_area: String,
    pub previous_map: Option<String>,
    pub hint: String,
    pub rewards: Vec<AreaCatalogDevEditReward>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaCatalogDevEditReward {
    pub label: String,
    pub text: String,
    #[serde(default)]
    pub priority: String,
}

pub fn save_area_catalog_dev_edit(
    _hints: &AreaHints,
    _collection_tasks: &CollectionTaskTracker,
    _previous_map: Option<&str>,
    request: AreaCatalogDevEditRequest,
) -> Result<AreaEvent, String> {
    if !settings::load().map(|s| s.dev_mode).unwrap_or(false) {
        log::warn!(target: "overlay-rust-catalog", "dev edit rejected: dev_mode off");
        return Err("dev 模式未开启".to_string());
    }

    let mode = request.mode.trim().to_lowercase();
    if mode != "map" && mode != "town" {
        return Err(format!("无效 mode: {}", request.mode));
    }

    let current_area = request.current_area.trim();
    if current_area.is_empty() {
        return Err("currentArea 不能为空".to_string());
    }
    let reward_count = request
        .rewards
        .iter()
        .filter(|reward| {
            !reward.label.trim().is_empty()
                || !reward.text.trim().is_empty()
                || !reward.priority.trim().is_empty()
        })
        .count();
    log::warn!(
        target: "overlay-rust-catalog",
        "legacy dev edit rejected mode={mode} area={current_area} previous_map={:?} hint_len={} reward_count={reward_count}",
        request.previous_map,
        request.hint.len()
    );

    Err(format!(
        "legacy areas.json inline edit is disabled for catalog schema 1.0; edit {current_area} in Catalog Dev data management and publish data/catalog.db"
    ))
}
