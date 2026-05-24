use std::collections::{HashMap, HashSet};
use std::fs;
use std::sync::{Arc, RwLock};
use std::time::SystemTime;

use crate::build_data::BuildExtraHint;
use crate::paths;
use crate::storage::{areas_catalog_modified, read_areas_catalog, AreaBook, AreaMapReward};
use crate::sync_util::{rw_read, rw_write};
use serde::Deserialize;
use serde::Serialize;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaReward {
    pub label: String,
    pub text: String,
    #[serde(default)]
    pub priority: String,
    #[serde(default, rename = "taskId")]
    pub task_id: String,
    #[serde(default)]
    pub completed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaEvent {
    pub area: String,
    pub area_level: Option<u32>,
    pub section: Option<String>,
    pub hint: String,
    pub extra_hint: String,
    pub rewards: Vec<AreaReward>,
    pub has_custom_hint: bool,
    pub timestamp: String,
    pub is_town: bool,
    pub previous_map: Option<String>,
    pub catalog_edit_map_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BuildOverride {
    #[serde(default)]
    sections: Vec<BuildSection>,
    #[serde(default)]
    towns: HashMap<String, BuildTownOverride>,
    #[serde(default, alias = "areas")]
    maps: HashMap<String, BuildMapOverride>,
    #[serde(default, rename = "extraHints")]
    extra_hints: Vec<BuildExtraHint>,
}

#[derive(Debug, Deserialize)]
struct BuildSection {
    #[serde(default)]
    town: Option<BuildTownEntry>,
    #[serde(default)]
    maps: Vec<BuildAreaEntry>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildTownEntry {
    name: String,
    #[serde(default)]
    default_hint: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildAreaEntry {
    name: String,
    #[serde(default)]
    hint: Option<String>,
    #[serde(default)]
    rewards: Option<Vec<AreaReward>>,
    #[serde(default)]
    town_hint: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildTownOverride {
    #[serde(default)]
    default_hint: Option<String>,
    #[serde(default)]
    hint: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BuildMapOverride {
    #[serde(default)]
    hint: Option<String>,
    #[serde(default)]
    rewards: Option<Vec<AreaReward>>,
    #[serde(default)]
    town_hint: Option<String>,
}

#[derive(Clone, Debug)]
struct MapInfo {
    hint: String,
    rewards: Vec<AreaReward>,
    town_hint: String,
    town: String,
    section: String,
}

#[derive(Clone, Debug)]
struct TownInfo {
    default_hint: String,
    section: String,
}

struct LoadedHints {
    maps: HashMap<String, MapInfo>,
    towns: HashMap<String, TownInfo>,
    extra_hints: HashMap<String, String>,
    catalog: HashSet<String>,
    files: HintFiles,
}

#[derive(Clone, Debug)]
struct HintFiles {
    build_file: String,
    areas_catalog_modified: Option<SystemTime>,
    build_modified: Option<SystemTime>,
}

#[derive(Clone, Default)]
pub struct AreaHints {
    maps: Arc<RwLock<HashMap<String, MapInfo>>>,
    towns: Arc<RwLock<HashMap<String, TownInfo>>>,
    extra_hints: Arc<RwLock<HashMap<String, String>>>,
    catalog: Arc<RwLock<HashSet<String>>>,
    files: Arc<RwLock<Option<HintFiles>>>,
}

impl AreaHints {
    pub fn load() -> Result<Self, Box<dyn std::error::Error>> {
        Self::load_with_build("")
    }

    pub fn load_with_build(build_file: &str) -> Result<Self, Box<dyn std::error::Error>> {
        let loaded = load_hints(build_file)?;
        log::info!(
            target: "overlay-rust-hints",
            "loaded {} map(s), {} town(s), build={build_file}",
            loaded.maps.len(),
            loaded.towns.len()
        );
        Ok(Self {
            maps: Arc::new(RwLock::new(loaded.maps)),
            towns: Arc::new(RwLock::new(loaded.towns)),
            extra_hints: Arc::new(RwLock::new(loaded.extra_hints)),
            catalog: Arc::new(RwLock::new(loaded.catalog)),
            files: Arc::new(RwLock::new(Some(loaded.files))),
        })
    }

    pub fn replace_with_build(&self, build_file: &str) -> Result<(), Box<dyn std::error::Error>> {
        let loaded = load_hints(build_file)?;
        log::debug!(
            target: "overlay-rust-hints",
            "replaced hints: {} map(s), build={build_file}",
            loaded.maps.len()
        );
        *rw_write(&self.maps) = loaded.maps;
        *rw_write(&self.towns) = loaded.towns;
        *rw_write(&self.extra_hints) = loaded.extra_hints;
        *rw_write(&self.catalog) = loaded.catalog;
        *rw_write(&self.files) = Some(loaded.files);
        Ok(())
    }

    pub fn is_in_areas_catalog(&self, area: &str) -> bool {
        let _ = self.reload_if_changed();
        rw_read(&self.catalog).contains(area)
    }

    pub fn reload_if_changed(&self) -> Result<bool, Box<dyn std::error::Error>> {
        let Some(files) = rw_read(&self.files).clone() else {
            return Ok(false);
        };
        let areas_catalog_modified = areas_catalog_modified();
        let build_modified = build_file_modified(&files.build_file);
        if areas_catalog_modified == files.areas_catalog_modified
            && build_modified == files.build_modified
        {
            return Ok(false);
        }
        self.replace_with_build(&files.build_file)?;
        Ok(true)
    }

    pub fn is_town(&self, area: &str) -> bool {
        let _ = self.reload_if_changed();
        rw_read(&self.towns).contains_key(area)
    }

    pub fn is_map(&self, area: &str) -> bool {
        let _ = self.reload_if_changed();
        rw_read(&self.maps).contains_key(area)
    }

    pub fn section_for_loaded(&self, area: &str) -> Option<String> {
        let maps = rw_read(&self.maps);
        let towns = rw_read(&self.towns);
        maps.get(area)
            .map(|map| map.section.clone())
            .filter(|section| !section.is_empty())
            .or_else(|| {
                towns
                    .get(area)
                    .map(|town| town.section.clone())
                    .filter(|section| !section.is_empty())
            })
    }

    pub fn town_for_map(&self, map_name: &str) -> Option<String> {
        let _ = self.reload_if_changed();
        rw_read(&self.maps)
            .get(map_name)
            .map(|map| map.town.clone())
            .filter(|town| !town.is_empty())
    }

    pub fn catalog_edit_map_name(&self, area: &str, previous_map: Option<&str>) -> Option<String> {
        let _ = self.reload_if_changed();
        if self.is_town(area) {
            let previous_map_name = previous_map?;
            if !self.is_map(previous_map_name) {
                return None;
            }
            let town = self.town_for_map(previous_map_name)?;
            if town == area {
                return Some(previous_map_name.to_string());
            }
            None
        } else {
            Some(area.to_string())
        }
    }

    pub fn active_build_file(&self) -> String {
        rw_read(&self.files)
            .as_ref()
            .map(|files| files.build_file.clone())
            .unwrap_or_default()
    }

    pub fn hint_for_loaded(&self, area: &str, previous_map: Option<&str>) -> (String, bool) {
        let maps = rw_read(&self.maps);
        if let Some(map) = maps.get(area) {
            if let Some(previous_map_name) = previous_map {
                if let Some(previous) = maps.get(previous_map_name) {
                    if !previous.town_hint.trim().is_empty()
                        && previous.town == map.town
                        && map_has_town_hub_rewards(map)
                    {
                        return (previous.town_hint.clone(), true);
                    }
                }
            }
            if !map.hint.trim().is_empty() || !map.rewards.is_empty() {
                return (map.hint.clone(), true);
            }
            return (
                format!("No hint configured for {area}. Add one in data/areas.json."),
                false,
            );
        }

        let towns = rw_read(&self.towns);
        if let Some(town) = towns.get(area) {
            if let Some(previous_map_name) = previous_map {
                if let Some(previous) = maps.get(previous_map_name) {
                    if previous.town == area {
                        let has_town_rewards = previous
                            .rewards
                            .iter()
                            .any(|reward| reward_label_matches_town(reward, area));
                        if !previous.town_hint.trim().is_empty() || has_town_rewards {
                            return (previous.town_hint.clone(), true);
                        }
                    }
                }
            }
            if !town.default_hint.trim().is_empty() {
                return (town.default_hint.clone(), true);
            }
            return (
                format!("Entered {area}. Add town hints in data/areas.json."),
                false,
            );
        }

        (
            format!("No hint configured for {area}. Add one in data/areas.json."),
            false,
        )
    }

    pub fn extra_hint_for_loaded(&self, area: &str, previous_map: Option<&str>) -> String {
        let extra_hints = rw_read(&self.extra_hints);
        if let Some(hint) = extra_hints.get(area) {
            return hint.clone();
        }
        if rw_read(&self.towns).contains_key(area) {
            if let Some(previous_map_name) = previous_map {
                if let Some(hint) = extra_hints.get(previous_map_name) {
                    return hint.clone();
                }
            }
        }
        String::new()
    }

    pub fn rewards_for_loaded(&self, area: &str, previous_map: Option<&str>) -> Vec<AreaReward> {
        let maps = rw_read(&self.maps);
        let towns = rw_read(&self.towns);
        if towns.contains_key(area) {
            return collect_town_rewards(area, previous_map, &maps);
        }

        collect_rewards(area, &maps)
    }

    pub fn collect_collection_task_definitions(
        &self,
    ) -> Vec<crate::collection_tasks::CollectionTaskDefinition> {
        let maps = rw_read(&self.maps);
        let mut tasks = Vec::new();

        for (area, map) in maps.iter() {
            for reward in &map.rewards {
                if !reward.priority.eq_ignore_ascii_case("M") {
                    continue;
                }
                tasks.push(crate::collection_tasks::CollectionTaskDefinition {
                    id: crate::collection_tasks::collection_task_id(area, &reward.label),
                    section: map.section.clone(),
                    area: area.clone(),
                    label: reward.label.clone(),
                    text: reward.text.clone(),
                });
            }
        }

        tasks
    }
}

fn load_hints(build_file: &str) -> Result<LoadedHints, Box<dyn std::error::Error>> {
    let areas = read_areas_catalog()?;
    let parsed = areas.book;
    let catalog = catalog_from_areas_book(&parsed);
    let mut maps = HashMap::new();
    let mut towns = HashMap::new();
    let mut extra_hints = HashMap::new();

    for section in parsed.sections {
        towns.insert(
            section.town.name.clone(),
            TownInfo {
                default_hint: section.town.default_hint,
                section: section.name.clone(),
            },
        );
        for entry in section.maps {
            if maps.contains_key(&entry.name) {
                log::warn!(
                    target: "overlay-rust-hints",
                    "duplicate map {} in section {}, keeping first entry",
                    entry.name,
                    section.name
                );
                continue;
            }
            maps.insert(
                entry.name,
                MapInfo {
                    hint: entry.hint,
                    rewards: map_rewards_to_runtime(&entry.rewards),
                    town_hint: entry.town_hint,
                    town: section.town.name.clone(),
                    section: section.name.clone(),
                },
            );
        }
    }

    let normalized_build_file = build_file.trim().to_string();
    if !normalized_build_file.is_empty() {
        let path = paths::build_file(&normalized_build_file)
            .ok_or_else(|| format!("build json not found: {build_file}"))?;
        let raw = fs::read_to_string(path)?;
        let overrides: BuildOverride = serde_json::from_str(&raw)?;
        apply_build_override(&mut maps, &mut towns, &mut extra_hints, overrides);
    }

    Ok(LoadedHints {
        maps,
        towns,
        extra_hints,
        catalog,
        files: HintFiles {
            build_file: normalized_build_file.clone(),
            areas_catalog_modified: areas_catalog_modified(),
            build_modified: build_file_modified(&normalized_build_file),
        },
    })
}

fn build_file_modified(build_file: &str) -> Option<SystemTime> {
    if build_file.is_empty() {
        return None;
    }
    let path = paths::build_file(build_file)?;
    fs::metadata(path).ok()?.modified().ok()
}

fn map_rewards_to_runtime(rewards: &[AreaMapReward]) -> Vec<AreaReward> {
    rewards
        .iter()
        .map(|reward| AreaReward {
            label: reward.label.clone(),
            text: reward.text.clone(),
            priority: reward.priority.clone(),
            task_id: String::new(),
            completed: false,
        })
        .collect()
}

fn catalog_from_areas_book(parsed: &AreaBook) -> HashSet<String> {
    let mut catalog = HashSet::new();
    for section in &parsed.sections {
        catalog.insert(section.town.name.clone());
        for entry in &section.maps {
            catalog.insert(entry.name.clone());
        }
    }
    catalog
}

fn apply_map_override(map: &mut MapInfo, entry: BuildMapOverride) {
    if let Some(hint) = entry.hint {
        map.hint = hint;
    }
    if let Some(rewards) = entry.rewards {
        map.rewards = rewards;
    }
    if let Some(town_hint) = entry.town_hint {
        map.town_hint = town_hint;
    }
}

fn apply_build_override(
    maps: &mut HashMap<String, MapInfo>,
    towns: &mut HashMap<String, TownInfo>,
    extra_hints: &mut HashMap<String, String>,
    overrides: BuildOverride,
) {
    for section in overrides.sections {
        let town_name = section.town.as_ref().map(|town| town.name.clone());
        if let Some(town) = section.town {
            let info = towns.entry(town.name).or_insert_with(|| TownInfo {
                default_hint: String::new(),
                section: String::new(),
            });
            if let Some(default_hint) = town.default_hint {
                info.default_hint = default_hint;
            }
        }
        for entry in section.maps {
            let map = maps.entry(entry.name).or_insert_with(|| MapInfo {
                hint: String::new(),
                rewards: Vec::new(),
                town_hint: String::new(),
                town: town_name.clone().unwrap_or_default(),
                section: String::new(),
            });
            if let Some(hint) = entry.hint {
                map.hint = hint;
            }
            if let Some(rewards) = entry.rewards {
                map.rewards = rewards;
            }
            if let Some(town_hint) = entry.town_hint {
                map.town_hint = town_hint;
            }
            if let Some(town) = &town_name {
                map.town = town.clone();
            }
        }
    }

    for (name, town_override) in overrides.towns {
        let info = towns.entry(name).or_insert_with(|| TownInfo {
            default_hint: String::new(),
            section: String::new(),
        });
        if let Some(default_hint) = town_override.default_hint.or(town_override.hint) {
            info.default_hint = default_hint;
        }
    }

    for (name, map_override) in overrides.maps {
        let map = maps.entry(name).or_insert_with(|| MapInfo {
            hint: String::new(),
            rewards: Vec::new(),
            town_hint: String::new(),
            town: String::new(),
            section: String::new(),
        });
        apply_map_override(map, map_override);
    }

    for entry in overrides.extra_hints {
        let name = entry.name.trim();
        let hint = entry.hint.trim();
        if !name.is_empty() && !hint.is_empty() {
            extra_hints.insert(name.to_string(), hint.to_string());
        }
    }
}

fn collect_rewards(area: &str, maps: &HashMap<String, MapInfo>) -> Vec<AreaReward> {
    let Some(map) = maps.get(area) else {
        return Vec::new();
    };

    let town_name = map.town.trim();
    let mut rewards = Vec::new();
    for reward in &map.rewards {
        if town_name.is_empty() || !reward_label_matches_town(reward, town_name) {
            push_reward_deduped(&mut rewards, reward.clone());
        }
    }
    rewards
}

fn push_reward_deduped(rewards: &mut Vec<AreaReward>, reward: AreaReward) {
    let key = (
        reward.label.trim().to_string(),
        reward.text.trim().to_string(),
        reward.priority.trim().to_uppercase(),
    );
    let duplicate = rewards.iter().any(|existing| {
        existing.label.trim() == key.0
            && existing.text.trim() == key.1
            && existing.priority.trim().to_uppercase() == key.2
    });
    if !duplicate {
        rewards.push(reward);
    }
}

fn collect_town_rewards(
    town_name: &str,
    previous_map: Option<&str>,
    maps: &HashMap<String, MapInfo>,
) -> Vec<AreaReward> {
    let Some(previous_map_name) = previous_map else {
        return Vec::new();
    };
    let Some(previous) = maps.get(previous_map_name) else {
        return Vec::new();
    };
    if previous.town != town_name {
        return Vec::new();
    }

    previous
        .rewards
        .iter()
        .filter(|reward| reward_label_matches_town(reward, town_name))
        .cloned()
        .collect()
}

fn normalize_label(label: &str) -> String {
    let trimmed = label.trim();
    if let Some(inner) = trimmed.strip_prefix('\u{300c}') {
        if let Some(end) = inner.find('\u{300d}') {
            return inner[..end].trim().to_string();
        }
    }
    trimmed.to_string()
}

fn reward_label_matches_town(reward: &AreaReward, town_name: &str) -> bool {
    reward_label_matches_town_name(&reward.label, town_name)
}

pub fn reward_label_matches_town_name(label: &str, town_name: &str) -> bool {
    let town = normalize_label(town_name);
    if town.is_empty() {
        return false;
    }

    let label = label.trim();
    if normalize_label(label) == town {
        return true;
    }

    label.starts_with(&format!("{town}-")) || label.starts_with(&format!("{town}("))
}

pub fn normalize_town_reward_label(town_name: &str, label: &str) -> String {
    let trimmed = label.trim();
    if trimmed.is_empty() {
        return format!("{town_name}-");
    }
    if reward_label_matches_town_name(trimmed, town_name) {
        return trimmed.to_string();
    }
    if trimmed.starts_with(&format!("{town_name}-")) {
        return trimmed.to_string();
    }
    format!("{town_name}-{trimmed}")
}

/// Map lists `{section_town}-…` rewards (e.g. 奧格姆村) — treat as hub when showing return `townHint`.
fn map_has_town_hub_rewards(map: &MapInfo) -> bool {
    let town = map.town.trim();
    if town.is_empty() {
        return false;
    }
    map.rewards
        .iter()
        .any(|reward| reward_label_matches_town(reward, town))
}
