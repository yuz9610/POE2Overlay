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
    latest_area_snapshot_from_lines_with_pending, latest_character_level_from_lines,
    parse_character_level, parse_generated_area, parse_scene_source,
    previous_map_before_snapshot, GeneratedAreaInfo,
};
use crate::log_tail::{read_tail_snapshot, tail_new_lines};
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
    compose_area_event(
        hints,
        collection_tasks,
        area,
        area_level,
        previous_map,
        timestamp,
    )
}

pub fn compose_area_event(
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
    let is_town = hints.is_town(area);
    let catalog_edit_map_name = hints.catalog_edit_map_name(area, previous_map);

    AreaEvent {
        area: area.to_string(),
        area_level,
        section,
        hint,
        extra_hint,
        rewards: collection_tasks.enrich_rewards(reward_area, rewards),
        has_custom_hint,
        timestamp,
        is_town,
        previous_map: previous_map.map(str::to_string),
        catalog_edit_map_name,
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

fn resolve_previous_map(
    hints: &AreaHints,
    profiles: &Arc<Mutex<ProfilesStore>>,
    worker_previous: Option<&str>,
) -> Option<String> {
    worker_previous
        .filter(|name| hints.is_map(name))
        .map(str::to_string)
        .or_else(|| {
            mutex_lock(profiles.as_ref())
                .active_last_map()
                .filter(|name| hints.is_map(name))
        })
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
        let (startup_lines, tail_snapshot) =
            read_tail_snapshot(&file_path, COLD_START_SCAN_BYTES).map_err(|error| {
                log::error!(target: "overlay-rust-watcher", "cold-start read failed: {error}");
                error.to_string()
            })?;
        if !tail_snapshot.buffer.trim().is_empty() {
            log::debug!(
                target: "overlay-rust-watcher",
                "cold-start trailing partial line ({} bytes)",
                tail_snapshot.buffer.len()
            );
        }
        let mut startup_scan: Vec<&str> = startup_lines.iter().map(String::as_str).collect();
        if !tail_snapshot.buffer.trim().is_empty() {
            startup_scan.push(tail_snapshot.buffer.as_str());
        }
        if let Some((_, character)) = latest_character_level_from_lines(startup_scan.iter().copied())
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
        if let Some((area, area_level, timestamp)) = latest_area_snapshot_from_lines_with_pending(
            &startup_lines,
            &tail_snapshot.buffer,
        ) {
            if hints.is_town(&area) {
                if let Some(log_previous) = previous_map_before_snapshot(
                    &startup_lines,
                    &tail_snapshot.buffer,
                    &area,
                    |name| hints.is_map(name),
                ) {
                    initial_previous_map = Some(log_previous);
                }
            }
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

            if hints.is_town(&area) {
                if let Some(previous_map_name) = initial_previous_map.as_deref() {
                    if hints.is_map(previous_map_name) {
                        mutex_lock(profiles.as_ref()).set_active_last_map(previous_map_name);
                    }
                }
            } else if hints.is_map(&area) {
                initial_previous_map = Some(area.clone());
                mutex_lock(profiles.as_ref()).set_active_last_map(&area);
            }
        }

        let stop_flag = Arc::new(AtomicBool::new(false));
        let worker_stop = stop_flag.clone();
        let mut position = tail_snapshot.position;
        let mut buffer = tail_snapshot.buffer;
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
                        let effective_previous = resolve_previous_map(
                            &hints,
                            &profiles,
                            previous_map.as_deref(),
                        );
                        let payload = build_area_event(
                            &hints,
                            &collection_tasks,
                            &area,
                            current_area_level,
                            effective_previous.as_deref(),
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
                                let departing_map = last_area
                                    .as_ref()
                                    .filter(|name| hints.is_map(name))
                                    .cloned();
                                log::info!(
                                    target: "overlay-rust-watcher",
                                    "area changed to {area} level={:?}",
                                    latest_generated_area.as_ref().map(|info| info.level)
                                );
                                last_area = Some(area.clone());
                                let area_level =
                                    latest_generated_area.as_ref().map(|info| info.level);
                                current_area_level = area_level;
                                let effective_previous = if hints.is_town(&area) {
                                    departing_map.or_else(|| {
                                        resolve_previous_map(
                                            &hints,
                                            &profiles,
                                            previous_map.as_deref(),
                                        )
                                    })
                                } else {
                                    resolve_previous_map(
                                        &hints,
                                        &profiles,
                                        previous_map.as_deref(),
                                    )
                                };
                                let payload = build_area_event(
                                    &hints,
                                    &collection_tasks,
                                    &area,
                                    area_level,
                                    effective_previous.as_deref(),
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
