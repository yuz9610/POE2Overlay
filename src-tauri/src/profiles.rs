use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::client_log::CharacterInfo;
use crate::paths;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharacterProfile {
    pub name: String,
    pub class_name: String,
    pub level: u32,
    #[serde(default)]
    pub last_seen: String,
    #[serde(default)]
    pub last_map: Option<String>,
    #[serde(
        default,
        rename = "completedCollectionTasks",
        alias = "completedMTasks"
    )]
    pub completed_collection_tasks: HashSet<String>,
    #[serde(default)]
    pub dismissed_flask_levels: HashSet<u32>,
    #[serde(default)]
    pub dismissed_gem_skill_levels: HashSet<u32>,
    #[serde(default)]
    pub build_file: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DismissedReminders {
    pub dismissed_flask_levels: Vec<u32>,
    pub dismissed_gem_skill_levels: Vec<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileSummary {
    pub name: String,
    pub class_name: String,
    pub level: u32,
    pub last_seen: String,
    pub build_file: String,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfilesState {
    pub active_profile_name: String,
    pub active_build_file: String,
    pub profiles: Vec<ProfileSummary>,
}

pub struct ProfilesStore {
    profile_dir: PathBuf,
    active_profile_name: String,
    profiles: HashMap<String, CharacterProfile>,
}

impl ProfilesStore {
    pub fn profile_dir() -> PathBuf {
        paths::profile_dir()
    }

    pub fn load(profile_dir: PathBuf) -> Self {
        let mut store = Self::empty(profile_dir);
        store.load_profile_files();
        if store.active_profile_name.is_empty() {
            store.active_profile_name = store.profiles.keys().min().cloned().unwrap_or_default();
        }
        if let Err(error) = store.save() {
            log::warn!(target: "overlay-rust-profiles", "save after load failed: {error}");
        }
        store
    }

    fn empty(profile_dir: PathBuf) -> Self {
        Self {
            profile_dir,
            active_profile_name: String::new(),
            profiles: HashMap::new(),
        }
    }

    pub fn empty_for_init() -> Self {
        Self::empty(Self::profile_dir())
    }

    fn load_profile_files(&mut self) {
        let Ok(entries) = fs::read_dir(&self.profile_dir) else {
            log::warn!(
                target: "overlay-rust-profiles",
                "profile dir unreadable: {}",
                self.profile_dir.display()
            );
            return;
        };

        let mut loaded = 0usize;
        for entry in entries.filter_map(Result::ok) {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
                continue;
            }

            let Some(profile) = fs::read_to_string(&path)
                .ok()
                .and_then(|raw| serde_json::from_str::<CharacterProfile>(&raw).ok())
            else {
                continue;
            };

            if !profile.name.trim().is_empty() {
                self.profiles.insert(profile.name.clone(), profile);
                loaded += 1;
            }
        }
        log::debug!(
            target: "overlay-rust-profiles",
            "loaded {loaded} profile file(s) from {}",
            self.profile_dir.display()
        );
    }

    pub fn save(&self) -> Result<(), String> {
        fs::create_dir_all(&self.profile_dir).map_err(|error| error.to_string())?;
        for profile in self.profiles.values() {
            self.save_profile(profile)?;
        }
        Ok(())
    }

    fn save_profile(&self, profile: &CharacterProfile) -> Result<(), String> {
        fs::create_dir_all(&self.profile_dir).map_err(|error| error.to_string())?;
        let path = paths::profile_file(&profile.name);
        let raw = format!(
            "{}\n",
            serde_json::to_string_pretty(profile).map_err(|error| error.to_string())?
        );
        fs::write(path, raw).map_err(|error| error.to_string())
    }

    pub fn active_character(&self) -> Option<CharacterInfo> {
        self.active_profile().map(|profile| CharacterInfo {
            name: profile.name.clone(),
            class_name: profile.class_name.clone(),
            level: profile.level,
            timestamp: profile.last_seen.clone(),
        })
    }

    pub fn active_last_map(&self) -> Option<String> {
        self.active_profile()
            .and_then(|profile| profile.last_map.clone())
    }

    pub fn active_profile(&self) -> Option<&CharacterProfile> {
        if self.active_profile_name.is_empty() {
            return None;
        }
        self.profiles.get(&self.active_profile_name)
    }

    pub fn active_build_file(&self) -> String {
        self.active_profile()
            .map(|profile| profile.build_file.clone())
            .unwrap_or_default()
    }

    pub fn migrate_legacy_settings_build_file(&mut self, legacy_build_file: &str) -> bool {
        let legacy = legacy_build_file.trim();
        if legacy.is_empty() {
            return false;
        }
        if self.active_profile_name.is_empty() {
            log::debug!(
                target: "overlay-rust-profiles",
                "skip settings.buildFile migration: no active profile (legacy={legacy})"
            );
            return false;
        }

        let Some(profile) = self.profiles.get_mut(&self.active_profile_name) else {
            log::warn!(
                target: "overlay-rust-profiles",
                "skip settings.buildFile migration: active profile missing (legacy={legacy})"
            );
            return false;
        };

        if !profile.build_file.trim().is_empty() {
            log::info!(
                target: "overlay-rust-profiles",
                "ignore legacy settings.buildFile={legacy}; active profile {} already has buildFile={}",
                self.active_profile_name,
                profile.build_file
            );
            return false;
        }

        profile.build_file = legacy.to_string();
        log::info!(
            target: "overlay-rust-profiles",
            "migrated legacy settings.buildFile={legacy} to active profile {}",
            self.active_profile_name
        );
        if let Err(error) = self.save() {
            log::warn!(target: "overlay-rust-profiles", "save after buildFile migration failed: {error}");
        }
        true
    }

    pub fn set_active_build_file(&mut self, build_file: &str) -> Result<(), String> {
        if self.active_profile_name.is_empty() {
            return Err("尚未選擇角色 profile。".into());
        }

        let normalized = build_file.trim().to_string();
        {
            let profile = self
                .profiles
                .get_mut(&self.active_profile_name)
                .ok_or_else(|| "目前 profile 不存在。".to_string())?;
            if profile.build_file == normalized {
                log::debug!(
                    target: "overlay-rust-profiles",
                    "active profile buildFile unchanged: {}",
                    normalized
                );
                return Ok(());
            }
            profile.build_file = normalized.clone();
        }

        log::info!(
            target: "overlay-rust-profiles",
            "set active profile {} buildFile={normalized}",
            self.active_profile_name
        );
        self.save()
    }

    pub fn list_state(&self) -> ProfilesState {
        let mut profiles: Vec<ProfileSummary> = self
            .profiles
            .values()
            .map(|profile| ProfileSummary {
                name: profile.name.clone(),
                class_name: profile.class_name.clone(),
                level: profile.level,
                last_seen: profile.last_seen.clone(),
                build_file: profile.build_file.clone(),
                active: profile.name == self.active_profile_name,
            })
            .collect();
        profiles.sort_by(|a, b| a.name.cmp(&b.name));
        ProfilesState {
            active_profile_name: self.active_profile_name.clone(),
            active_build_file: self.active_build_file(),
            profiles,
        }
    }

    pub fn switch_profile(&mut self, name: &str) -> Result<(), String> {
        if !self.profiles.contains_key(name) {
            log::warn!(target: "overlay-rust-profiles", "switch failed, profile not found: {name}");
            return Err(format!("找不到角色 profile：{name}"));
        }
        self.active_profile_name = name.to_string();
        self.save()
    }

    pub fn activate_from_log_character(
        &mut self,
        character: &CharacterInfo,
    ) -> (bool, Option<CharacterInfo>) {
        let name = character.name.trim();
        if name.is_empty() {
            return (false, self.active_character());
        }

        let profile_changed = self.active_profile_name != name;
        if !self.profiles.contains_key(name) {
            self.upsert_profile_from_character(character, false);
        }
        if profile_changed {
            self.active_profile_name = name.to_string();
        }
        let _ = self.save();
        (profile_changed, self.active_character())
    }

    pub fn sync_from_log(&mut self, character: &CharacterInfo) -> bool {
        let name = character.name.trim();
        if name.is_empty() {
            return false;
        }

        let profile_changed = self.active_profile_name != name;
        self.upsert_profile_from_character(character, true);
        if profile_changed {
            self.active_profile_name = name.to_string();
        }
        let _ = self.save();
        profile_changed
    }

    fn upsert_profile_from_character(
        &mut self,
        character: &CharacterInfo,
        update_active_fields: bool,
    ) {
        let name = character.name.trim().to_string();
        if name.is_empty() {
            return;
        }

        let is_new_profile = !self.profiles.contains_key(&name);
        let profile = self
            .profiles
            .entry(name.clone())
            .or_insert_with(|| CharacterProfile {
                name: name.clone(),
                class_name: character.class_name.clone(),
                level: character.level,
                last_seen: character.timestamp.clone(),
                last_map: None,
                completed_collection_tasks: HashSet::new(),
                dismissed_flask_levels: HashSet::new(),
                dismissed_gem_skill_levels: HashSet::new(),
                build_file: String::new(),
            });

        if is_new_profile || update_active_fields {
            profile.class_name = character.class_name.clone();
            profile.level = character.level;
            profile.last_seen = character.timestamp.clone();
        }
    }

    pub fn is_collection_task_completed(&self, id: &str) -> bool {
        self.active_profile()
            .is_some_and(|profile| profile.completed_collection_tasks.contains(id))
    }

    pub fn dismissed_reminders(&self) -> DismissedReminders {
        let Some(profile) = self.active_profile() else {
            return DismissedReminders {
                dismissed_flask_levels: Vec::new(),
                dismissed_gem_skill_levels: Vec::new(),
            };
        };

        let mut dismissed_flask_levels: Vec<u32> =
            profile.dismissed_flask_levels.iter().copied().collect();
        dismissed_flask_levels.sort_unstable();
        let mut dismissed_gem_skill_levels: Vec<u32> =
            profile.dismissed_gem_skill_levels.iter().copied().collect();
        dismissed_gem_skill_levels.sort_unstable();

        DismissedReminders {
            dismissed_flask_levels,
            dismissed_gem_skill_levels,
        }
    }

    pub fn dismiss_flask_reminder(&mut self, level: u32) -> Result<(), String> {
        if self.active_profile_name.is_empty() {
            return Err("尚未選擇角色 profile。".into());
        }

        {
            let profile = self
                .profiles
                .get_mut(&self.active_profile_name)
                .ok_or_else(|| "目前 profile 不存在。".to_string())?;
            profile.dismissed_flask_levels.insert(level);
        }

        self.save()
    }

    pub fn dismiss_gem_reminder(&mut self, skill_level: u32) -> Result<(), String> {
        if self.active_profile_name.is_empty() {
            return Err("尚未選擇角色 profile。".into());
        }

        {
            let profile = self
                .profiles
                .get_mut(&self.active_profile_name)
                .ok_or_else(|| "目前 profile 不存在。".to_string())?;
            profile.dismissed_gem_skill_levels.insert(skill_level);
        }

        self.save()
    }

    pub fn set_collection_task_completed(
        &mut self,
        id: &str,
        completed: bool,
    ) -> Result<(), String> {
        if self.active_profile_name.is_empty() {
            return Err("尚未選擇角色 profile。".into());
        }

        {
            let profile = self
                .profiles
                .get_mut(&self.active_profile_name)
                .ok_or_else(|| "目前 profile 不存在。".to_string())?;

            if completed {
                profile.completed_collection_tasks.insert(id.to_string());
            } else {
                profile.completed_collection_tasks.remove(id);
            }
        }

        self.save()
    }

    pub fn set_active_last_map(&mut self, area: &str) {
        if self.active_profile_name.is_empty() {
            return;
        }

        let Some(profile) = self.profiles.get_mut(&self.active_profile_name) else {
            return;
        };

        if profile.last_map.as_deref() == Some(area) {
            return;
        }

        profile.last_map = Some(area.to_string());
        let name = profile.name.clone();
        let _ = self
            .profiles
            .get(&name)
            .ok_or_else(|| "profile not found".to_string())
            .and_then(|profile| self.save_profile(profile));
    }
}
