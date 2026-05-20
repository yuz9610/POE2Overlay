use std::collections::HashMap;

use serde::Deserialize;

/// On-disk shape of `data/areas.json` (unchanged for editors and git).
#[derive(Debug, Clone, Deserialize)]
pub struct AreaBook {
    #[serde(default)]
    pub sections: Vec<AreaSection>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AreaSection {
    pub name: String,
    pub town: TownEntry,
    #[serde(default)]
    pub maps: Vec<AreaEntry>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TownEntry {
    pub name: String,
    #[serde(default)]
    pub default_hint: String,
    #[serde(default, rename = "seasonReward")]
    pub season_reward: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaEntry {
    pub name: String,
    #[serde(default)]
    pub hint: String,
    #[serde(default)]
    pub rewards: Vec<AreaMapReward>,
    #[serde(default)]
    pub town_hint: String,
    /// Optional inline season reward (future). Sidecar `season_rewards.json` wins when both exist.
    #[serde(default, rename = "seasonReward")]
    pub season_reward: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaMapReward {
    pub label: String,
    pub text: String,
    #[serde(default)]
    pub priority: String,
}

/// Merged areas + season rewards (one catalog unit for overlay and SQLite).
#[derive(Debug, Clone)]
pub struct AreasCatalog {
    pub book: AreaBook,
    /// Key = area name (town or map), value = legacy season string (`text` or `text|H`).
    pub season_rewards: HashMap<String, String>,
}

impl AreasCatalog {
    pub fn from_book_and_sidecar(book: AreaBook, sidecar: Option<HashMap<String, String>>) -> Self {
        let mut season_rewards = sidecar.unwrap_or_default();
        for section in &book.sections {
            if let Some(raw) = section.town.season_reward.as_deref() {
                merge_season_entry(&mut season_rewards, &section.town.name, raw);
            }
            for entry in &section.maps {
                if let Some(raw) = entry.season_reward.as_deref() {
                    merge_season_entry(&mut season_rewards, &entry.name, raw);
                }
            }
        }
        Self {
            book,
            season_rewards,
        }
    }
}

fn merge_season_entry(map: &mut HashMap<String, String>, name: &str, raw: &str) {
    let name = name.trim();
    let raw = raw.trim();
    if name.is_empty() || raw.is_empty() {
        return;
    }
    map.entry(name.to_string())
        .or_insert_with(|| raw.to_string());
}
