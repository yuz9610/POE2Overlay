use std::fs;

use serde::Deserialize;

use crate::area_hints::{
    normalize_town_reward_label, reward_label_matches_town_name, AreaEvent, AreaHints,
};
use crate::collection_tasks::CollectionTaskTracker;
use crate::paths;
use crate::settings;
use crate::storage::{
    reimport_areas_catalog_from_json, AreaBook, AreaEntry, AreaMapReward, AreaSection, TownEntry,
};
use crate::watcher;

const DEV_PENDING_SECTION: &str = "_DevPending";
const DEV_PENDING_TOWN: &str = "待分配";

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

    let storage_map = if mode == "town" {
        let previous = request
            .previous_map
            .as_deref()
            .or(previous_map)
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .ok_or_else(|| "town 模式需要有效的 previousMap".to_string())?;
        let town = hints
            .town_for_map(previous)
            .ok_or_else(|| format!("找不到 map 所属 town: {previous}"))?;
        if town != current_area {
            return Err("上一张 map 不属于目前 town".to_string());
        }
        previous.to_string()
    } else {
        current_area.to_string()
    };

    log::info!(
        target: "overlay-rust-catalog",
        "dev edit save mode={mode} area={current_area} storage_map={storage_map}"
    );

    let mut book = read_areas_book()?;
    let section_hint = hints.section_for_loaded(current_area);
    let (section_index, map_index, created) =
        find_or_create_map_entry(&mut book, &storage_map, section_hint.as_deref())?;

    if created {
        log::warn!(
            target: "overlay-rust-catalog",
            "dev edit created map entry {storage_map} in section {}",
            book.sections[section_index].name
        );
    }

    let town_name = book.sections[section_index].town.name.clone();
    let map_entry = &mut book.sections[section_index].maps[map_index];

    if mode == "town" {
        map_entry.town_hint = request.hint;
        let mut kept: Vec<AreaMapReward> = map_entry
            .rewards
            .iter()
            .filter(|reward| !reward_label_matches_town_name(&reward.label, &town_name))
            .cloned()
            .collect();
        for reward in request.rewards {
            let text = reward.text.trim();
            if reward.label.trim().is_empty() && text.is_empty() {
                continue;
            }
            kept.push(AreaMapReward {
                label: normalize_town_reward_label(&town_name, &reward.label),
                text: text.to_string(),
                priority: reward.priority.trim().to_uppercase(),
            });
        }
        map_entry.rewards = kept;
    } else {
        map_entry.hint = request.hint;
        let mut kept: Vec<AreaMapReward> = map_entry
            .rewards
            .iter()
            .filter(|reward| reward_label_matches_town_name(&reward.label, &town_name))
            .cloned()
            .collect();
        for reward in request.rewards {
            let text = reward.text.trim();
            if reward.label.trim().is_empty() && text.is_empty() {
                continue;
            }
            kept.push(AreaMapReward {
                label: reward.label.trim().to_string(),
                text: text.to_string(),
                priority: reward.priority.trim().to_uppercase(),
            });
        }
        map_entry.rewards = kept;
    }

    write_areas_book(&book)?;
    reimport_areas_catalog_from_json().map_err(|error| error.to_string())?;
    hints
        .replace_with_build(&hints.active_build_file())
        .map_err(|error| error.to_string())?;
    collection_tasks.rebuild_definitions(hints);

    let timestamp = chrono::Local::now().format("%H:%M:%S").to_string();
    let effective_previous = if mode == "town" {
        request.previous_map.as_deref().or(previous_map)
    } else {
        previous_map
    };
    Ok(watcher::compose_area_event(
        hints,
        collection_tasks,
        current_area,
        None,
        effective_previous,
        timestamp,
    ))
}

fn read_areas_book() -> Result<AreaBook, String> {
    let path = paths::areas_file_path();
    if !path.is_file() {
        return Ok(AreaBook {
            sections: Vec::new(),
        });
    }
    let raw = fs::read_to_string(&path).map_err(|error| error.to_string())?;
    let stripped = raw.trim_start_matches('\u{feff}');
    serde_json::from_str(stripped).map_err(|error| error.to_string())
}

fn write_areas_book(book: &AreaBook) -> Result<(), String> {
    let path = paths::areas_file_path();
    let json = serde_json::to_string_pretty(book).map_err(|error| error.to_string())?;
    fs::write(&path, format!("{json}\n")).map_err(|error| error.to_string())?;
    log::debug!(
        target: "overlay-rust-catalog",
        "wrote areas.json path={}",
        path.display()
    );
    Ok(())
}

fn find_or_create_map_entry(
    book: &mut AreaBook,
    map_name: &str,
    section_hint: Option<&str>,
) -> Result<(usize, usize, bool), String> {
    if let Some((section_index, map_index)) = find_map_entry(book, map_name) {
        return Ok((section_index, map_index, false));
    }

    if let Some(section_name) = section_hint.filter(|name| !name.is_empty()) {
        if let Some(section_index) = book
            .sections
            .iter()
            .position(|section| section.name == section_name)
        {
            let map_index = book.sections[section_index].maps.len();
            book.sections[section_index]
                .maps
                .push(empty_map_entry(map_name));
            return Ok((section_index, map_index, true));
        }
    }

    let section_index = book
        .sections
        .iter()
        .position(|section| section.name == DEV_PENDING_SECTION);
    let section_index = match section_index {
        Some(index) => index,
        None => {
            book.sections.push(AreaSection {
                name: DEV_PENDING_SECTION.to_string(),
                town: TownEntry {
                    name: DEV_PENDING_TOWN.to_string(),
                    default_hint: String::new(),
                },
                maps: Vec::new(),
            });
            book.sections.len() - 1
        }
    };

    let map_index = book.sections[section_index].maps.len();
    book.sections[section_index]
        .maps
        .push(empty_map_entry(map_name));
    Ok((section_index, map_index, true))
}

fn find_map_entry(book: &AreaBook, map_name: &str) -> Option<(usize, usize)> {
    for (section_index, section) in book.sections.iter().enumerate() {
        if let Some(map_index) = section.maps.iter().position(|entry| entry.name == map_name) {
            return Some((section_index, map_index));
        }
    }
    None
}

fn empty_map_entry(map_name: &str) -> AreaEntry {
    AreaEntry {
        name: map_name.to_string(),
        hint: String::new(),
        rewards: Vec::new(),
        town_hint: String::new(),
    }
}
