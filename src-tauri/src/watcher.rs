use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use chrono::Local;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::area_hints::{AreaEvent, AreaHints};
use crate::client_log::{CharacterInfo, ClientLogEvent, ClientTxtActivity};
use crate::collection_tasks::CollectionTaskTracker;
use crate::log_parser::{
    latest_area_snapshot_from_lines, latest_character_level_from_lines, parse_character_level,
    parse_generated_area, parse_scene_source, GeneratedAreaInfo,
};
use crate::log_tail::{read_recent_lines, tail_new_lines};
use crate::profiles::ProfilesStore;
use crate::sync_util::mutex_lock;

pub struct LogWatcher {
    stop_flag: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

const COLD_START_SCAN_BYTES: u64 = 8 * 1024 * 1024;
const WATCH_INTERVAL: Duration = Duration::from_millis(400);
const MAX_RETRY_DELAY: Duration = Duration::from_secs(5);

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct WatcherStatus {
    state: &'static str,
    message: String,
}

fn emit_watcher_status(app: &AppHandle, state: &'static str, message: impl Into<String>) {
    let _ = app.emit(
        "watcher-status",
        WatcherStatus {
            state,
            message: message.into(),
        },
    );
}

fn log_unknown_area(hints: &AreaHints, area: &str) {
    if hints.is_in_areas_catalog(area) {
        return;
    }
    log::error!(
        target: "overlay-rust-watcher",
        "area not found in areas.json: {area}"
    );
}

fn build_area_event(
    hints: &AreaHints,
    collection_tasks: &CollectionTaskTracker,
    area: &str,
    area_level: Option<u32>,
    previous_map: Option<&str>,
    timestamp: String,
) -> AreaEvent {
    log_unknown_area(hints, area);
    let (hint, has_custom_hint) = hints.hint_for_loaded(area, previous_map);
    let extra_hint = hints.extra_hint_for_loaded(area, previous_map);
    let rewards = hints.rewards_for_loaded(area, previous_map);
    let reward_area = if hints.is_town(area) {
        previous_map.unwrap_or(area)
    } else {
        area
    };

    let section = hints.section_for_loaded(area);

    AreaEvent {
        area: area.to_string(),
        area_level,
        section,
        hint,
        extra_hint,
        rewards: collection_tasks.enrich_rewards(reward_area, rewards),
        has_custom_hint,
        timestamp,
    }
}

fn sync_character_from_log(
    app: &AppHandle,
    profiles: &Arc<Mutex<ProfilesStore>>,
    character: CharacterInfo,
) {
    let profile_changed = {
        let mut store = mutex_lock(profiles.as_ref());
        let changed = store.sync_from_log(&character);
        if changed {
            let _ = app.emit("profile-changed", store.list_state());
        }
        changed
    };
    let _ = app.emit("character-changed", character);
    if profile_changed {
        let _ = app.emit("collection-tasks-changed", ());
    }
}

impl LogWatcher {
    pub fn start(
        app: AppHandle,
        path: String,
        hints: AreaHints,
        collection_tasks: CollectionTaskTracker,
        profiles: Arc<Mutex<ProfilesStore>>,
        emit_client_lines: bool,
    ) -> Result<(Self, Option<AreaEvent>), String> {
        let file_path = PathBuf::from(&path);
        if !file_path.is_file() {
            log::error!(target: "overlay-rust-watcher", "Client.txt not found: {path}");
            return Err(format!("找不到 Client.txt：{path}"));
        }

        log::info!(
            target: "overlay-rust-watcher",
            "cold-start scan path={} bytes={COLD_START_SCAN_BYTES}",
            file_path.display()
        );
        let startup_lines =
            read_recent_lines(&file_path, COLD_START_SCAN_BYTES).map_err(|error| {
                log::error!(target: "overlay-rust-watcher", "cold-start read failed: {error}");
                error.to_string()
            })?;
        if let Some((_, character)) =
            latest_character_level_from_lines(startup_lines.iter().map(String::as_str))
        {
            let (profile_changed, active_character, profiles_state) = {
                let mut store = mutex_lock(profiles.as_ref());
                let (changed, active_character) = store.activate_from_log_character(&character);
                (changed, active_character, store.list_state())
            };
            if profile_changed {
                let _ = app.emit("profile-changed", profiles_state);
                let _ = app.emit("collection-tasks-changed", ());
            }
            if let Some(character) = active_character {
                log::info!(
                    target: "overlay-rust-watcher",
                    "cold-start character {} Lv{}",
                    character.name,
                    character.level
                );
                let _ = app.emit("character-changed", character);
            }
        }

        let mut initial_previous_map = mutex_lock(profiles.as_ref()).active_last_map();
        let mut initial_last_area = None;
        let mut initial_area_level = None;
        let mut initial_event = None;
        if let Some((area, area_level, timestamp)) = latest_area_snapshot_from_lines(&startup_lines)
        {
            let payload = build_area_event(
                &hints,
                &collection_tasks,
                &area,
                area_level,
                initial_previous_map.as_deref(),
                timestamp,
            );
            let _ = app.emit("area-changed", &payload);
            log::info!(
                target: "overlay-rust-watcher",
                "cold-start area={} level={:?}",
                payload.area,
                payload.area_level
            );
            initial_event = Some(payload);
            initial_last_area = Some(area.clone());
            initial_area_level = area_level;

            if hints.is_map(&area) {
                initial_previous_map = Some(area.clone());
                mutex_lock(profiles.as_ref()).set_active_last_map(&area);
            }
        }

        let stop_flag = Arc::new(AtomicBool::new(false));
        let worker_stop = stop_flag.clone();
        let mut position = std::fs::metadata(&file_path).map(|m| m.len()).unwrap_or(0);
        let mut buffer = String::new();
        emit_watcher_status(&app, "running", "監聽中");

        let handle = thread::spawn(move || {
            let profiles = profiles;
            let mut last_area = initial_last_area;
            let mut previous_map = initial_previous_map;
            let mut latest_generated_area: Option<GeneratedAreaInfo> = None;
            let mut current_area_level = initial_area_level;
            let mut retry_delay = WATCH_INTERVAL;
            let mut retrying = false;
            while !worker_stop.load(Ordering::Relaxed) {
                if matches!(hints.reload_if_changed(), Ok(true)) {
                    log::info!(target: "overlay-rust-hints", "hot reload detected, refreshing area event");
                    collection_tasks.rebuild_definitions(&hints);
                    if let Some(area) = last_area.clone() {
                        let timestamp = Local::now().to_rfc3339();
                        let payload = build_area_event(
                            &hints,
                            &collection_tasks,
                            &area,
                            current_area_level,
                            previous_map.as_deref(),
                            timestamp,
                        );
                        let _ = app.emit("area-changed", payload);
                    }
                }

                match tail_new_lines(&file_path, &mut position, &mut buffer) {
                    Ok(lines) => {
                        if retrying {
                            emit_watcher_status(&app, "running", "監聽中");
                            retrying = false;
                            retry_delay = WATCH_INTERVAL;
                        }
                        for line in lines {
                            let timestamp = Local::now().to_rfc3339();
                            let _ = app.emit(
                                "client-txt-activity",
                                ClientTxtActivity {
                                    timestamp: timestamp.clone(),
                                },
                            );
                            if emit_client_lines {
                                let log_payload = ClientLogEvent {
                                    line: line.clone(),
                                    timestamp: timestamp.clone(),
                                };
                                let _ = app.emit("client-log-line", log_payload);
                            }

                            if let Some(generated_area) = parse_generated_area(&line) {
                                latest_generated_area = Some(generated_area);
                            }

                            if let Some(character) = parse_character_level(&line, timestamp.clone())
                            {
                                log::debug!(
                                    target: "overlay-rust-watcher",
                                    "character update {} Lv{}",
                                    character.name,
                                    character.level
                                );
                                sync_character_from_log(&app, &profiles, character);
                            }

                            if let Some(area) = parse_scene_source(&line) {
                                if last_area.as_ref() == Some(&area) {
                                    continue;
                                }
                                log::info!(
                                    target: "overlay-rust-watcher",
                                    "area changed to {area} level={:?}",
                                    latest_generated_area.as_ref().map(|info| info.level)
                                );
                                last_area = Some(area.clone());
                                let area_level =
                                    latest_generated_area.as_ref().map(|info| info.level);
                                current_area_level = area_level;
                                let payload = build_area_event(
                                    &hints,
                                    &collection_tasks,
                                    &area,
                                    area_level,
                                    previous_map.as_deref(),
                                    timestamp,
                                );
                                let _ = app.emit("area-changed", payload);

                                if hints.is_map(&area) {
                                    previous_map = Some(area.clone());
                                    mutex_lock(&profiles).set_active_last_map(&area);
                                }
                            }
                        }
                    }
                    Err(error) => {
                        log::warn!(target: "overlay-rust-watcher", "tail read failed, retrying: {error}");
                        buffer.clear();
                        retrying = true;
                        emit_watcher_status(&app, "retrying", format!("重試中：{}", error));
                        thread::sleep(retry_delay);
                        retry_delay = (retry_delay * 2).min(MAX_RETRY_DELAY);
                        continue;
                    }
                }
                thread::sleep(WATCH_INTERVAL);
            }
            log::info!(target: "overlay-rust-watcher", "worker thread stopped");
            emit_watcher_status(&app, "stopped", "未啟動");
        });

        Ok((
            Self {
                stop_flag,
                handle: Some(handle),
            },
            initial_event,
        ))
    }

    pub fn stop(self) {
        log::info!(target: "overlay-rust-watcher", "stop requested");
        self.stop_flag.store(true, Ordering::Relaxed);
        if let Some(handle) = self.handle {
            let _ = handle.join();
        }
    }
}
