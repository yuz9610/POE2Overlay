use serde::{Deserialize, Serialize};

/// Runtime area catalog shape reconstructed from catalog schema 1.0.
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct AreaBook {
    #[serde(default)]
    pub sections: Vec<AreaSection>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct AreaSection {
    pub name: String,
    pub town: TownEntry,
    #[serde(default)]
    pub maps: Vec<AreaEntry>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TownEntry {
    pub name: String,
    #[serde(default)]
    pub default_hint: String,
    /// Stable area id (poe2db page slug). Populated by catalog loaders; may be
    /// empty for older snapshots.
    #[serde(default)]
    pub stable_id: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaEntry {
    pub name: String,
    #[serde(default)]
    pub hint: String,
    #[serde(default)]
    pub rewards: Vec<AreaMapReward>,
    #[serde(default)]
    pub town_hint: String,
    /// Stable area id (poe2db page slug). Populated by catalog loaders; may be
    /// empty for older snapshots.
    #[serde(default)]
    pub stable_id: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AreaMapReward {
    pub label: String,
    pub text: String,
    #[serde(default)]
    pub priority: String,
}

/// Areas catalog (single `data/catalog.db` source).
#[derive(Debug, Clone)]
pub struct AreasCatalog {
    pub book: AreaBook,
}

pub const SEASON_REWARD_LABEL: &str = "赛季奖励";

impl AreasCatalog {
    pub fn from_book(mut book: AreaBook) -> Self {
        normalize_season_rewards_in_book(&mut book);
        Self { book }
    }
}

fn normalize_season_rewards_in_book(book: &mut AreaBook) {
    for section in &mut book.sections {
        for entry in &mut section.maps {
            rename_legacy_season_labels(&mut entry.rewards);
            dedupe_rewards(&mut entry.rewards);
        }
    }
}

fn rename_legacy_season_labels(rewards: &mut [AreaMapReward]) {
    for reward in rewards.iter_mut() {
        if is_legacy_season_label(&reward.label) && reward.label != SEASON_REWARD_LABEL {
            reward.label = SEASON_REWARD_LABEL.to_string();
        }
    }
}

fn is_legacy_season_label(label: &str) -> bool {
    let trimmed = label.trim();
    trimmed.eq_ignore_ascii_case("season") || trimmed == SEASON_REWARD_LABEL
}

fn dedupe_rewards(rewards: &mut Vec<AreaMapReward>) {
    let mut seen = std::collections::HashSet::new();
    rewards.retain(|reward| {
        let key = (
            reward.label.trim().to_string(),
            reward.text.trim().to_string(),
            reward.priority.trim().to_uppercase(),
        );
        seen.insert(key)
    });
}
