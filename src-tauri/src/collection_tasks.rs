use std::sync::{Arc, Mutex, RwLock};

use serde::Serialize;

use crate::area_hints::{AreaHints, AreaReward};
use crate::profiles::ProfilesStore;
use crate::sync_util::{mutex_lock, rw_read, rw_write};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionTaskItem {
    pub id: String,
    pub section: String,
    pub area: String,
    pub label: String,
    pub text: String,
    pub completed: bool,
}

#[derive(Debug, Clone)]
pub struct CollectionTaskDefinition {
    pub id: String,
    pub section: String,
    pub area: String,
    pub label: String,
    pub text: String,
}

#[derive(Clone)]
pub struct CollectionTaskTracker {
    definitions: Arc<RwLock<Vec<CollectionTaskDefinition>>>,
    profiles: Arc<Mutex<ProfilesStore>>,
}

pub fn collection_task_id(area: &str, label: &str) -> String {
    format!("{area}::{label}")
}

impl CollectionTaskTracker {
    pub fn new(profiles: Arc<Mutex<ProfilesStore>>) -> Self {
        Self {
            definitions: Arc::new(RwLock::new(Vec::new())),
            profiles,
        }
    }

    pub fn rebuild_definitions(&self, hints: &AreaHints) {
        let definitions = hints.collect_collection_task_definitions();
        log::debug!(
            target: "overlay-rust-hints",
            "collection tasks rebuilt count={}",
            definitions.len()
        );
        *rw_write(&self.definitions) = definitions;
    }

    pub fn list_with_status(&self) -> Vec<CollectionTaskItem> {
        let profiles = mutex_lock(&self.profiles);
        rw_read(&self.definitions)
            .iter()
            .map(|task| CollectionTaskItem {
                id: task.id.clone(),
                section: task.section.clone(),
                area: task.area.clone(),
                label: task.label.clone(),
                text: task.text.clone(),
                completed: profiles.is_collection_task_completed(&task.id),
            })
            .collect()
    }

    pub fn set_completed(&self, id: &str, completed: bool) -> Result<(), String> {
        mutex_lock(&self.profiles).set_collection_task_completed(id, completed)
    }

    pub fn enrich_rewards(&self, reward_area: &str, rewards: Vec<AreaReward>) -> Vec<AreaReward> {
        let profiles = mutex_lock(&self.profiles);
        rewards
            .into_iter()
            .map(|mut reward| {
                if reward.priority.eq_ignore_ascii_case("M") {
                    let task_id = collection_task_id(reward_area, &reward.label);
                    reward.task_id = task_id.clone();
                    reward.completed = profiles.is_collection_task_completed(&task_id);
                }
                reward
            })
            .collect()
    }
}
