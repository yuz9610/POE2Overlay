use std::fs;

use chrono::Local;
use serde::Deserialize;
use serde_json::Value;

use crate::area_hints::{AreaEvent, AreaHints};
use crate::collection_tasks::CollectionTaskTracker;
use crate::paths;
use crate::settings;
use crate::storage::read_areas_catalog;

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
    hints: &AreaHints,
    collection_tasks: &CollectionTaskTracker,
    previous_map: Option<&str>,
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
    let target_area = if mode == "town" {
        request
            .previous_map
            .as_deref()
            .or(previous_map)
            .ok_or("town edit requires previousMap".to_string())?
    } else {
        current_area
    };
    let target_area_id = resolve_area_id(target_area)?;
    write_areas_info_zh_tw(&target_area_id, current_area, &mode, &request)?;
    log::info!(
        target: "overlay-rust-catalog",
        "area dev edit saved sidecar=areasInfo_zh-TW.json mode={mode} area={current_area} target={target_area} target_id={target_area_id} note=no-runtime-db-reimport"
    );

    let reward_area = if mode == "town" {
        target_area
    } else {
        current_area
    };
    let rewards = normalize_request_rewards(current_area, &mode, &request);
    let enriched = collection_tasks.enrich_rewards(reward_area, rewards);
    Ok(AreaEvent {
        area: current_area.to_string(),
        area_level: None,
        section: hints.section_for_loaded(current_area),
        hint: request.hint.clone(),
        extra_hint: hints.extra_hint_for_loaded(current_area, previous_map),
        rewards: enriched,
        has_custom_hint: !request.hint.trim().is_empty() || !request.rewards.is_empty(),
        timestamp: Local::now().to_rfc3339(),
        is_town: mode == "town",
        previous_map: previous_map.map(str::to_string),
        catalog_edit_map_name: Some(target_area.to_string()),
    })
}

fn resolve_area_id(area_name: &str) -> Result<String, String> {
    let catalog = read_areas_catalog().map_err(|error| error.to_string())?;
    for section in catalog.book.sections {
        if section.town.name == area_name {
            return Ok(section.town.stable_id);
        }
        for map in section.maps {
            if map.name == area_name {
                return Ok(map.stable_id);
            }
        }
    }
    Err(format!("area not found in catalog.db: {area_name}"))
}

fn write_areas_info_zh_tw(
    target_area_id: &str,
    current_area: &str,
    mode: &str,
    request: &AreaCatalogDevEditRequest,
) -> Result<(), String> {
    let path = paths::data_dir().join("areasInfo_zh-TW.json");
    let raw = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    let mut document: Value = serde_json::from_str(&raw).map_err(|error| error.to_string())?;
    let sections = document
        .get_mut("sections")
        .and_then(Value::as_array_mut)
        .ok_or("areasInfo_zh-TW.json missing sections array".to_string())?;

    for section in sections {
        let maps = section
            .get_mut("maps")
            .and_then(Value::as_array_mut)
            .ok_or("areasInfo_zh-TW.json section missing maps array".to_string())?;
        for map in maps {
            let map_id = map.get("id").and_then(Value::as_str).unwrap_or_default();
            if map_id != target_area_id {
                continue;
            }
            if mode == "town" {
                map["townHint"] = Value::String(request.hint.clone());
                map["rewards"] = Value::Array(
                    normalize_request_rewards(current_area, mode, request)
                        .into_iter()
                        .map(reward_to_json)
                        .collect(),
                );
            } else {
                map["hint"] = Value::String(request.hint.clone());
                map["rewards"] = Value::Array(
                    normalize_request_rewards(current_area, mode, request)
                        .into_iter()
                        .map(reward_to_json)
                        .collect(),
                );
            }
            let output = format!(
                "{}\n",
                serde_json::to_string_pretty(&document).map_err(|error| error.to_string())?
            );
            fs::write(&path, output).map_err(|error| error.to_string())?;
            return Ok(());
        }
    }
    Err(format!(
        "area id not found in areasInfo_zh-TW.json: {target_area_id}"
    ))
}

fn normalize_request_rewards(
    current_area: &str,
    mode: &str,
    request: &AreaCatalogDevEditRequest,
) -> Vec<crate::area_hints::AreaReward> {
    request
        .rewards
        .iter()
        .filter_map(|reward| {
            let label = reward.label.trim();
            let text = reward.text.trim();
            let priority = reward.priority.trim();
            if label.is_empty() && text.is_empty() && priority.is_empty() {
                return None;
            }
            let label = if mode == "town" && !label.starts_with(&format!("{current_area}-")) {
                format!("{current_area}-{label}")
            } else {
                label.to_string()
            };
            Some(crate::area_hints::AreaReward {
                label,
                text: text.to_string(),
                priority: priority.to_string(),
                task_id: String::new(),
                completed: false,
            })
        })
        .collect()
}

fn reward_to_json(reward: crate::area_hints::AreaReward) -> Value {
    let id = if reward.label.trim().is_empty() {
        "reward".to_string()
    } else {
        format!("reward-{}", reward.label.trim())
    };
    serde_json::json!({
        "id": id,
        "label": reward.label,
        "text": reward.text,
        "priority": reward.priority,
    })
}
