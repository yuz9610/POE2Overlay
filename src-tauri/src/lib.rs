mod affix_shorthand;
mod app_log;
mod area_catalog_dev_edit;
mod area_hints;
mod bd_catalog;
mod build_conversion;
mod build_data;
mod build_draft;
mod build_watcher;
pub mod catalog_baseline_export;
mod catalog_dev_browse;
mod catalog_diff_runner;
mod catalog_fetch_runner;
mod catalog_import_runner;
pub mod catalog_json_reimport;
mod catalog_normalized_patch;
mod catalog_pipeline_util;
mod catalog_process_runner;
mod client_log;
mod collection_tasks;
mod file_dialog;
mod flask_reminders;
mod gem_data;
mod gem_reminders;
mod item_mod_data;
mod log_parser;
mod log_tail;
mod overlay_hotkey;
mod paths;
mod pseudo_affix_tier;
mod process_stats;
mod profiles;
mod settings;
mod storage;
mod sync_util;
mod watcher;
mod window_state;

use std::sync::{
    atomic::{AtomicBool, AtomicU64, Ordering},
    Arc, Mutex,
};

static COMPACT_WINDOW_MODE: AtomicBool = AtomicBool::new(false);
static WALKTHROUGH_SESSION_ACTIVE: AtomicBool = AtomicBool::new(false);

pub(crate) fn is_compact_window_mode() -> bool {
    COMPACT_WINDOW_MODE.load(Ordering::Relaxed)
}

fn should_persist_window_geometry() -> bool {
    !WALKTHROUGH_SESSION_ACTIVE.load(Ordering::Relaxed)
}

fn log_window_frame(event: &str, window: &tauri::WebviewWindow, extra: &str) {
    match (window.outer_position(), window.outer_size()) {
        (Ok(position), Ok(size)) => log::debug!(
            target: "overlay-rust-window",
            "{event} x={} y={} w={} h={} mode={}",
            position.x,
            position.y,
            size.width,
            size.height,
            extra
        ),
        _ => log::warn!(target: "overlay-rust-window", "{event} frame unavailable {extra}"),
    }
}
use std::time::Duration;

use crate::sync_util::mutex_lock;
use area_hints::{AreaEvent, AreaHints};
use build_data::{
    list_build_files as load_build_files, load_build_info as read_build_info,
    save_build_info as write_build_info, BuildInfo,
};
use build_draft::{
    import_build_json as import_build_document, list_build_draft_files, ImportBuildResult,
};
use build_watcher::BuildWatcher;
use client_log::CharacterInfo;
use collection_tasks::{CollectionTaskItem, CollectionTaskTracker};
use flask_reminders::FlaskReminder;
use gem_data::GemData;
use gem_reminders::GemReminder;
use item_mod_data::EquipmentRecommendation;
use overlay_hotkey::{OverlayHotkeyManager, OverlayHotkeyStatus};
use process_stats::{ProcessStats, SharedProcessMonitor};
use profiles::{DismissedReminders, ProfilesState, ProfilesStore};
use settings::{AppSettings, BdManagerSettings, CatalogDevSettings, WindowState};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, State, WindowEvent,
};
use watcher::LogWatcher;

struct AppState {
    watcher: Mutex<Option<LogWatcher>>,
    build_watcher: Mutex<Option<BuildWatcher>>,
    hints: Mutex<AreaHints>,
    profiles: Arc<Mutex<ProfilesStore>>,
    collection_tasks: Mutex<CollectionTaskTracker>,
    process_monitor: SharedProcessMonitor,
    overlay_hotkey: OverlayHotkeyManager,
    window_state_save_sequence: Arc<AtomicU64>,
}

/// 頂欄（狀態列與 ─／×）在未按 Alt 時仍可點擊，避免關閉鈕被穿透。
const TOP_CHROME_CLICK_HEIGHT: f64 = 56.0;

fn should_ignore_cursor_events(window: &tauri::WebviewWindow, alt_down: bool) -> bool {
    if alt_down {
        return false;
    }
    match window.cursor_position() {
        Ok(position) if (0.0..TOP_CHROME_CLICK_HEIGHT).contains(&position.y) => false,
        Ok(_) => true,
        Err(error) => {
            log::debug!(
                target: "overlay-rust-app",
                "cursor_position unavailable for click-through gate: {error}"
            );
            true
        }
    }
}

#[cfg(windows)]
fn start_alt_click_gate(window: tauri::WebviewWindow) {
    use std::thread;
    use std::time::Duration;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_MENU};

    thread::spawn(move || {
        let mut last_ignore_cursor_events = None;
        loop {
            let alt_down = unsafe { GetAsyncKeyState(VK_MENU as i32) } < 0;
            let ignore_cursor_events = should_ignore_cursor_events(&window, alt_down);
            if last_ignore_cursor_events != Some(ignore_cursor_events) {
                let _ = window.set_ignore_cursor_events(ignore_cursor_events);
                last_ignore_cursor_events = Some(ignore_cursor_events);
            }
            thread::sleep(Duration::from_millis(40));
        }
    });
}

#[cfg(not(windows))]
fn start_alt_click_gate(window: tauri::WebviewWindow) {
    use std::thread;
    use std::time::Duration;

    thread::spawn(move || {
        let mut last_ignore_cursor_events = None;
        loop {
            let ignore_cursor_events = should_ignore_cursor_events(&window, false);
            if last_ignore_cursor_events != Some(ignore_cursor_events) {
                let _ = window.set_ignore_cursor_events(ignore_cursor_events);
                last_ignore_cursor_events = Some(ignore_cursor_events);
            }
            thread::sleep(Duration::from_millis(40));
        }
    });
}

fn emit_profile_changed(app: &AppHandle, profiles: &ProfilesStore) {
    let _ = app.emit("profile-changed", profiles.list_state());
}

#[tauri::command]
fn quit_application(app: AppHandle, window: tauri::WebviewWindow) {
    log::info!(target: "overlay-rust-app", "quit requested from UI");
    if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
        persist_compact_ball_state(&window);
    } else {
        persist_current_window_state(&window);
    }
    app.exit(0);
}

#[tauri::command]
fn settings_file_exists() -> bool {
    settings::settings_file_exists()
}

#[tauri::command]
fn load_settings() -> Result<AppSettings, String> {
    settings::load().map_err(|e| {
        log::error!(target: "overlay-rust-settings", "load failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn save_settings(
    app: AppHandle,
    state: State<AppState>,
    settings: AppSettings,
) -> Result<(), String> {
    log::info!(target: "overlay-rust-settings", "save_settings invoked from frontend");
    let previous_locale = settings::load()
        .ok()
        .map(|prev| settings::effective_locale(&prev).to_string());
    let new_locale = settings::effective_locale(&settings).to_string();
    settings::save_user_settings(settings.clone()).map_err(|e| {
        log::error!(target: "overlay-rust-settings", "save failed: {e}");
        e.to_string()
    })?;
    let status = state.overlay_hotkey.apply(&app, &settings);
    log::debug!(
        target: "overlay-rust-hotkey",
        "save_settings reapply registered={} shortcut={}",
        status.registered,
        status.shortcut
    );
    let locale_changed = previous_locale
        .as_deref()
        .map(|prev| prev != new_locale.as_str())
        .unwrap_or(true);
    if locale_changed {
        if let Err(error) = apply_locale_change(&app, &state, &new_locale) {
            log::warn!(
                target: "overlay-rust-settings",
                "locale change reload partially failed: {error}"
            );
        }
    }
    Ok(())
}

/// Apply a locale change: swap loader locale, invalidate area-hints cache via
/// `replace_with_build`, rebuild collection tasks, and emit `locale-changed`
/// so the three frontends can refresh their catalog-derived views.
fn apply_locale_change(
    app: &AppHandle,
    state: &State<AppState>,
    new_locale: &str,
) -> Result<(), String> {
    storage::set_areas_loader_locale(new_locale);
    log::info!(
        target: "overlay-rust-storage",
        "clear_areas_catalog_cache invalidate reason=locale-change"
    );
    let build_file = {
        let profiles = state.profiles.lock().map_err(|e| e.to_string())?;
        profiles.active_build_file().to_string()
    };
    log::info!(
        target: "overlay-rust-hints",
        "reload_area_hints triggered by=locale-change build={build_file}"
    );
    let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
    hints
        .replace_with_build(&build_file)
        .map_err(|e| e.to_string())?;
    state
        .collection_tasks
        .lock()
        .map_err(|e| e.to_string())?
        .rebuild_definitions(&hints);
    let payload = serde_json::json!({ "locale": new_locale });
    if let Err(error) = app.emit("locale-changed", payload) {
        log::warn!(
            target: "overlay-rust-settings",
            "failed to emit locale-changed event: {error}"
        );
    } else {
        log::info!(
            target: "overlay-rust-settings",
            "locale-changed emitted locale={new_locale}"
        );
    }
    Ok(())
}

#[tauri::command]
fn get_overlay_hotkey_status(state: State<AppState>) -> Result<OverlayHotkeyStatus, String> {
    Ok(state.overlay_hotkey.status())
}

#[tauri::command]
fn load_bd_manager_settings() -> Result<BdManagerSettings, String> {
    let settings = settings::load_bd_manager_settings().map_err(|e| {
        log::error!(target: "bd-manager-rust-settings", "load failed: {e}");
        e.to_string()
    })?;
    let locale = settings.language.as_deref().unwrap_or("zh-TW");
    storage::set_areas_loader_locale(locale);
    log::debug!(
        target: "bd-manager-rust-settings",
        "load_bd_manager_settings applied catalog locale={locale}"
    );
    Ok(settings)
}

#[tauri::command]
fn save_bd_manager_settings(settings: BdManagerSettings) -> Result<(), String> {
    log::info!(
        target: "bd-manager-rust-settings",
        "save_bd_manager_settings invoked language={:?}",
        settings.language
    );
    let locale = settings.language.as_deref().unwrap_or("zh-TW");
    storage::set_areas_loader_locale(locale);
    settings::save_bd_manager_settings(&settings).map_err(|e| {
        log::error!(target: "bd-manager-rust-settings", "save failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn load_catalog_dev_settings() -> Result<CatalogDevSettings, String> {
    settings::load_catalog_dev_settings().map_err(|e| {
        log::error!(target: "catalog-dev-rust-settings", "load failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn save_catalog_dev_settings(settings: CatalogDevSettings) -> Result<(), String> {
    log::info!(
        target: "catalog-dev-rust-settings",
        "save_catalog_dev_settings invoked language={:?}",
        settings.language
    );
    settings::save_catalog_dev_settings(&settings).map_err(|e| {
        log::error!(target: "catalog-dev-rust-settings", "save failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn reapply_overlay_hotkey(
    app: AppHandle,
    state: State<AppState>,
) -> Result<OverlayHotkeyStatus, String> {
    let status = state.overlay_hotkey.retry(&app);
    log::debug!(
        target: "overlay-rust-hotkey",
        "manual reapply registered={} shortcut={}",
        status.registered,
        status.shortcut
    );
    Ok(status)
}

#[tauri::command]
fn load_character(state: State<AppState>) -> Result<Option<CharacterInfo>, String> {
    Ok(state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .active_character())
}

#[tauri::command]
fn list_profiles(state: State<AppState>) -> Result<ProfilesState, String> {
    Ok(state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .list_state())
}

#[tauri::command]
fn switch_profile(app: AppHandle, state: State<AppState>, name: String) -> Result<(), String> {
    log::info!(target: "overlay-rust-profiles", "switch profile to {name}");
    {
        let mut profiles = state.profiles.lock().map_err(|e| e.to_string())?;
        profiles.switch_profile(&name)?;
        emit_profile_changed(&app, &profiles);
        log::debug!(
            target: "overlay-rust-profiles",
            "switched active buildFile={}",
            profiles.active_build_file()
        );
    }
    if let Some(character) = state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .active_character()
    {
        let _ = app.emit("character-changed", character);
    }
    let _ = app.emit("collection-tasks-changed", ());
    Ok(())
}

#[tauri::command]
fn set_active_profile_build_file(
    app: AppHandle,
    state: State<AppState>,
    build_file: String,
) -> Result<(), String> {
    log::info!(target: "overlay-rust-profiles", "set active profile build_file={build_file}");
    {
        let mut profiles = state.profiles.lock().map_err(|e| e.to_string())?;
        profiles.set_active_build_file(&build_file)?;
        emit_profile_changed(&app, &profiles);
    }
    Ok(())
}

#[tauri::command]
fn detect_client_txt() -> Option<String> {
    settings::detect_client_txt()
}

#[tauri::command]
fn pick_client_txt_path() -> Result<Option<String>, String> {
    Ok(file_dialog::pick_client_txt_file().map(|path| path.to_string_lossy().into_owned()))
}

#[tauri::command]
fn list_build_files() -> Vec<String> {
    load_build_files()
}

#[tauri::command]
fn load_build_info(build_file: String) -> Result<Option<BuildInfo>, String> {
    read_build_info(&build_file).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_build_info(build_file: String, build: BuildInfo) -> Result<(), String> {
    write_build_info(&build_file, &build)
}

#[tauri::command]
fn list_build_drafts() -> Vec<String> {
    list_build_draft_files()
}

#[tauri::command]
fn load_build_draft(build_file: String) -> Result<serde_json::Value, String> {
    build_draft::load_build_draft(&build_file)
}

#[tauri::command]
fn save_build_draft(build_file: String, draft: serde_json::Value) -> Result<(), String> {
    build_draft::save_build_draft(&build_file, &draft)
}

#[tauri::command]
fn import_build_json(raw_json: String) -> Result<ImportBuildResult, String> {
    import_build_document(&raw_json)
}

#[tauri::command]
fn pick_and_import_build_json() -> Result<Option<ImportBuildResult>, String> {
    build_draft::pick_and_import_build_json()
}

#[tauri::command]
fn convert_build_draft(
    build_file: String,
) -> Result<build_conversion::BuildDraftConversionResult, String> {
    build_conversion::convert_build_draft(&build_file)
}

#[tauri::command]
fn publish_converted_build(
    build_file: String,
    build: BuildInfo,
) -> Result<build_conversion::BuildDraftPublishResult, String> {
    build_conversion::publish_converted_build(&build_file, &build)
}

#[tauri::command]
fn load_catalog_dev_browse_summary(
    request: catalog_dev_browse::CatalogDevBrowseRequest,
) -> Result<catalog_dev_browse::CatalogDevBrowseSummary, String> {
    catalog_dev_browse::load_catalog_dev_browse_summary(request)
}

#[tauri::command]
fn load_catalog_dev_browse_detail(
    request: catalog_dev_browse::CatalogDevBrowseDetailRequest,
) -> Result<catalog_dev_browse::CatalogDevBrowseDetail, String> {
    catalog_dev_browse::load_catalog_dev_browse_detail(request)
}

#[tauri::command]
fn load_areas_catalog_summary() -> Result<bd_catalog::AreasCatalogSummary, String> {
    bd_catalog::load_areas_catalog_summary()
}

#[tauri::command]
fn load_modifier_families() -> Result<Vec<bd_catalog::ModifierFamilyEntry>, String> {
    bd_catalog::load_modifier_families()
}

#[tauri::command]
fn load_gear_catalog() -> Result<bd_catalog::GearCatalogSummary, String> {
    bd_catalog::load_gear_catalog()
}

#[tauri::command]
fn load_flask_reminders() -> Result<Vec<FlaskReminder>, String> {
    log::debug!(target: "overlay-rust-catalog", "command load_flask_reminders");
    flask_reminders::load().map_err(|e| {
        log::error!(target: "overlay-rust-catalog", "load_flask_reminders failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn load_gem_reminders() -> Result<Vec<GemReminder>, String> {
    log::debug!(target: "overlay-rust-catalog", "command load_gem_reminders");
    gem_reminders::load().map_err(|e| {
        log::error!(target: "overlay-rust-catalog", "load_gem_reminders failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn load_gem_data() -> Result<GemData, String> {
    log::info!(target: "overlay-rust-catalog", "command load_gem_data");
    gem_data::load().map_err(|e| {
        log::error!(target: "overlay-rust-catalog", "load_gem_data failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn get_equipment_recommendation(
    gear: serde_json::Value,
    character_level: u32,
) -> Result<EquipmentRecommendation, String> {
    log::debug!(target: "overlay-rust-catalog", "command get_equipment_recommendation");
    item_mod_data::equipment_recommendation(gear, character_level).map_err(|e| {
        log::error!(target: "overlay-rust-catalog", "get_equipment_recommendation failed: {e}");
        e.to_string()
    })
}

#[tauri::command]
fn reload_area_hints(state: State<AppState>, build_file: String) -> Result<(), String> {
    log::info!(target: "overlay-rust-hints", "reload build={build_file}");
    let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
    hints.replace_with_build(&build_file).map_err(|e| {
        log::error!(target: "overlay-rust-hints", "reload failed: {e}");
        e.to_string()
    })?;
    state
        .collection_tasks
        .lock()
        .map_err(|e| e.to_string())?
        .rebuild_definitions(&hints);
    Ok(())
}

#[tauri::command]
fn save_area_catalog_dev_edit(
    state: State<AppState>,
    request: area_catalog_dev_edit::AreaCatalogDevEditRequest,
) -> Result<AreaEvent, String> {
    let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
    let collection_tasks = state
        .collection_tasks
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let previous_map = mutex_lock(state.profiles.as_ref()).active_last_map();
    area_catalog_dev_edit::save_area_catalog_dev_edit(
        &hints,
        &collection_tasks,
        previous_map.as_deref(),
        request,
    )
}

#[tauri::command]
fn start_watcher(
    app: AppHandle,
    state: State<AppState>,
    path: String,
    dev_mode: bool,
) -> Result<Option<AreaEvent>, String> {
    let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
    let collection_tasks = state
        .collection_tasks
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    let profiles = state.profiles.clone();
    collection_tasks.rebuild_definitions(&hints);
    let mut slot = state.watcher.lock().map_err(|e| e.to_string())?;
    if let Some(existing) = slot.take() {
        log::info!(target: "overlay-rust-watcher", "stopping existing watcher before restart");
        existing.stop();
    }
    log::info!(target: "overlay-rust-watcher", "starting watcher path={path} dev_mode={dev_mode}");
    let (watcher, initial_event) = LogWatcher::start(
        app.clone(),
        path,
        hints,
        collection_tasks,
        profiles,
        dev_mode,
    )?;
    *slot = Some(watcher);
    if initial_event.is_some() {
        log::debug!(target: "overlay-rust-watcher", "cold-start area event emitted");
    }
    Ok(initial_event)
}

#[tauri::command]
fn start_build_watcher(
    app: AppHandle,
    state: State<AppState>,
    build_file: String,
) -> Result<(), String> {
    let mut slot = state.build_watcher.lock().map_err(|e| e.to_string())?;
    if let Some(existing) = slot.take() {
        log::info!(target: "overlay-rust-build", "stopping existing build watcher");
        existing.stop();
    }
    log::info!(target: "overlay-rust-build", "starting build watcher build={build_file}");
    let watcher = BuildWatcher::start(app, build_file)?;
    *slot = Some(watcher);
    Ok(())
}

#[tauri::command]
fn stop_build_watcher(state: State<AppState>) -> Result<(), String> {
    let mut slot = state.build_watcher.lock().map_err(|e| e.to_string())?;
    if let Some(existing) = slot.take() {
        existing.stop();
    }
    Ok(())
}

#[tauri::command]
fn set_active_build_watch(state: State<AppState>, build_file: String) -> Result<(), String> {
    let slot = state.build_watcher.lock().map_err(|e| e.to_string())?;
    if let Some(watcher) = slot.as_ref() {
        watcher.set_active_build_file(&build_file);
    }
    Ok(())
}

#[tauri::command]
fn stop_watcher(state: State<AppState>) -> Result<(), String> {
    let mut slot = state.watcher.lock().map_err(|e| e.to_string())?;
    if let Some(existing) = slot.take() {
        log::info!(target: "overlay-rust-watcher", "watcher stopped");
        existing.stop();
    }
    Ok(())
}

#[tauri::command]
fn list_collection_tasks(state: State<AppState>) -> Result<Vec<CollectionTaskItem>, String> {
    let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
    let tracker = state.collection_tasks.lock().map_err(|e| e.to_string())?;
    tracker.rebuild_definitions(&hints);
    Ok(tracker.list_with_status())
}

#[tauri::command]
fn set_collection_task_completed(
    app: AppHandle,
    state: State<AppState>,
    id: String,
    completed: bool,
) -> Result<(), String> {
    log::info!(
        target: "overlay-rust-profiles",
        "collection task {id} completed={completed}"
    );
    state
        .collection_tasks
        .lock()
        .map_err(|e| e.to_string())?
        .set_completed(&id, completed)?;
    let _ = app.emit("collection-tasks-changed", ());
    Ok(())
}

#[tauri::command]
fn get_dismissed_reminders(state: State<AppState>) -> Result<DismissedReminders, String> {
    Ok(state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .dismissed_reminders())
}

#[tauri::command]
fn dismiss_flask_reminder(state: State<AppState>, level: u32) -> Result<(), String> {
    state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .dismiss_flask_reminder(level)
}

#[tauri::command]
fn dismiss_gem_reminder(state: State<AppState>, skill_level: u32) -> Result<(), String> {
    state
        .profiles
        .lock()
        .map_err(|e| e.to_string())?
        .dismiss_gem_reminder(skill_level)
}

#[tauri::command]
fn get_process_stats(state: State<AppState>) -> Result<ProcessStats, String> {
    log::trace!(target: "overlay-rust-app", "get_process_stats");
    state
        .process_monitor
        .lock()
        .map_err(|e| e.to_string())
        .map(|mut monitor| monitor.sample())
}

pub(crate) fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

pub(crate) fn current_window_state(window: &tauri::WebviewWindow) -> Option<WindowState> {
    let position = window.outer_position().ok()?;
    let size = window.outer_size().ok()?;
    let state = WindowState {
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
    };
    window_state::valid_window_state(window, &state).then_some(state)
}

fn apply_startup_window_state(window: &tauri::WebviewWindow) {
    let Ok(settings) = settings::load() else {
        log::warn!(target: "overlay-rust-app", "startup window: settings load failed; using tauri defaults");
        return;
    };

    if settings.compact_mode {
        if let Some(ball) = settings.compact_ball_state {
            if window_state::is_compact_ball_state(window, &ball)
                || window_state::valid_window_state(window, &ball)
            {
                window_state::apply_window_frame(window, ball, "compact-ball");
                COMPACT_WINDOW_MODE.store(true, Ordering::Relaxed);
                return;
            }
            log::warn!(
                target: "overlay-rust-app",
                "startup compact ball state invalid; falling back to overlay window state"
            );
        }
    }

    let Some(state) = settings.window_state else {
        log::info!(target: "overlay-rust-app", "startup window: no saved window_state; using tauri defaults");
        return;
    };

    window_state::apply_window_frame(window, state, "overlay");
}

pub(crate) fn persist_compact_ball_state(window: &tauri::WebviewWindow) {
    if !should_persist_window_geometry() {
        log::debug!(
            target: "overlay-rust-window",
            "persist_compact_ball_state skipped: walkthrough active"
        );
        return;
    }
    if !COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
        log::debug!(
            target: "overlay-rust-window",
            "persist_compact_ball_state skipped: not compact mode"
        );
        return;
    }
    let Some(state) = current_window_state(window) else {
        if let (Ok(position), Ok(size)) = (window.outer_position(), window.outer_size()) {
            log::warn!(
                target: "overlay-rust-window",
                "persist_compact_ball_state skipped: invalid frame x={} y={} w={} h={} scale={} \
                 is_ball={}",
                position.x,
                position.y,
                size.width,
                size.height,
                window.scale_factor().unwrap_or(1.0),
                window_state::is_compact_ball_state(
                    window,
                    &settings::WindowState {
                        x: position.x,
                        y: position.y,
                        width: size.width,
                        height: size.height,
                    },
                )
            );
        } else {
            log::warn!(target: "overlay-rust-window", "persist_compact_ball_state skipped: invalid frame");
        }
        return;
    };
    if !window_state::is_compact_ball_state(window, &state) {
        log::debug!(
            target: "overlay-rust-window",
            "persist_compact_ball_state skipped: size too large w={} h={} scale={}",
            state.width,
            state.height,
            window.scale_factor().unwrap_or(1.0)
        );
        return;
    }
    let Ok(mut settings) = settings::load() else {
        return;
    };
    if !settings.compact_mode {
        log::debug!(
            target: "overlay-rust-window",
            "persist_compact_ball_state skipped: settings.compact_mode=false"
        );
        return;
    }
    log::debug!(
        target: "overlay-rust-window",
        "persist_compact_ball_state write x={} y={} w={} h={}",
        state.x,
        state.y,
        state.width,
        state.height
    );
    settings.compact_ball_state = Some(state);
    let _ = settings::save(&settings);
}

pub(crate) fn persist_current_window_state(window: &tauri::WebviewWindow) {
    if !should_persist_window_geometry() {
        log::debug!(
            target: "overlay-rust-window",
            "persist_current_window_state skipped: walkthrough active"
        );
        return;
    }
    if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
        log::debug!(
            target: "overlay-rust-window",
            "persist_current_window_state skipped: compact mode"
        );
        return;
    }
    if let Some(state) = current_window_state(window) {
        let _ = settings::save_window_state(state);
    } else {
        log::warn!(target: "overlay-rust-window", "persist_current_window_state skipped: invalid frame");
    }
}

#[tauri::command]
fn trace_app_log(level: String, target: String, event: String, payload: Option<serde_json::Value>) {
    let message = match payload {
        Some(value) => format!("{event} {value}"),
        None => event,
    };
    match level.to_ascii_lowercase().as_str() {
        "error" => log::error!(target: target.as_str(), "{message}"),
        "warn" => log::warn!(target: target.as_str(), "{message}"),
        "debug" => log::debug!(target: target.as_str(), "{message}"),
        "trace" => log::trace!(target: target.as_str(), "{message}"),
        _ => log::info!(target: target.as_str(), "{message}"),
    }
}

#[tauri::command]
fn trace_window_layout_snapshot(window: tauri::WebviewWindow, event: String) {
    window_state::log_layout_snapshot(&window, &event, is_compact_window_mode());
}

#[tauri::command]
fn set_compact_window_mode(compact: bool) {
    log::debug!(target: "overlay-rust-window", "set_compact_window_mode compact={compact}");
    COMPACT_WINDOW_MODE.store(compact, Ordering::Relaxed);
}

#[tauri::command]
fn set_walkthrough_session_active(active: bool) {
    WALKTHROUGH_SESSION_ACTIVE.store(active, Ordering::Relaxed);
    log::debug!(target: "overlay-rust-window", "set_walkthrough_session_active active={active}");
}

#[tauri::command]
fn cancel_pending_window_state_saves(state: State<'_, AppState>) {
    let bumped = state
        .window_state_save_sequence
        .fetch_add(1_000_000, Ordering::Relaxed)
        + 1_000_000;
    log::debug!(
        target: "overlay-rust-window",
        "cancel_pending_window_state_saves bumped seq to {bumped}"
    );
}

#[tauri::command]
fn persist_overlay_window_state(window: tauri::WebviewWindow) -> Result<(), String> {
    let mode = if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
        "compact"
    } else {
        "overlay"
    };
    log_window_frame("persist_overlay_window_state begin", &window, mode);
    if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
        persist_compact_ball_state(&window);
    } else {
        persist_current_window_state(&window);
    }
    log_window_frame("persist_overlay_window_state end", &window, mode);
    Ok(())
}

fn schedule_window_state_save(window: tauri::WebviewWindow, save_sequence: Arc<AtomicU64>) {
    let sequence = save_sequence.fetch_add(1, Ordering::Relaxed) + 1;
    log::debug!(
        target: "overlay-rust-window",
        "schedule_window_state_save queued seq={sequence} walkthrough_active={}",
        WALKTHROUGH_SESSION_ACTIVE.load(Ordering::Relaxed)
    );
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(350));
        let latest = save_sequence.load(Ordering::Relaxed);
        let walkthrough = !should_persist_window_geometry();
        if latest != sequence {
            log::debug!(
                target: "overlay-rust-window",
                "schedule_window_state_save skipped seq={sequence} latest={latest} (superseded)"
            );
            return;
        }
        if walkthrough {
            log::debug!(
                target: "overlay-rust-window",
                "schedule_window_state_save skipped seq={sequence} (walkthrough active)"
            );
            return;
        }
        log::debug!(
            target: "overlay-rust-window",
            "schedule_window_state_save executing seq={sequence}"
        );
        window_state::log_layout_snapshot(
            &window,
            "pre-save",
            COMPACT_WINDOW_MODE.load(Ordering::Relaxed),
        );
        if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
            persist_compact_ball_state(&window);
        } else {
            persist_current_window_state(&window);
        }
    });
}

#[tauri::command]
fn save_compact_session(
    ball_state: settings::WindowState,
    anchor_offset: settings::CompactOverlayAnchorOffset,
) -> Result<(), String> {
    settings::save_compact_session(ball_state, anchor_offset).map_err(|e| e.to_string())
}

#[tauri::command]
fn clear_compact_session() -> Result<(), String> {
    settings::clear_compact_session().map_err(|e| e.to_string())
}

fn setup_tray(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let show_item = MenuItem::with_id(app, "show", "顯示視窗", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

    let mut tray_builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("PoE2 Area Overlay");

    if let Some(icon) = app.default_window_icon() {
        tray_builder = tray_builder.icon(icon.clone());
    }

    let _tray = tray_builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_main_window(app),
            "quit" => {
                log::info!(target: "overlay-rust-app", "quit requested from tray");
                if let Some(window) = app.get_webview_window("main") {
                    if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
                        persist_compact_ball_state(&window);
                    } else {
                        persist_current_window_state(&window);
                    }
                }
                app.exit(0)
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run_overlay() {
    if let Err(message) = paths::init_data_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }
    if let Err(message) = paths::init_config_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }

    let dev_mode = settings::load()
        .map(|settings| settings.dev_mode)
        .unwrap_or(false);
    if let Err(error) = app_log::init(dev_mode) {
        eprintln!("failed to initialize logging: {error}");
    }

    let hints = AreaHints::load().unwrap_or_else(|error| {
        log::error!(target: "overlay-rust-hints", "initial load failed: {error}");
        AreaHints::default()
    });
    let profiles = Arc::new(Mutex::new(ProfilesStore::empty_for_init()));
    let window_state_save_sequence = Arc::new(AtomicU64::new(0));

    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(AppState {
            watcher: Mutex::new(None),
            build_watcher: Mutex::new(None),
            hints: Mutex::new(hints),
            profiles: profiles.clone(),
            collection_tasks: Mutex::new(CollectionTaskTracker::new(profiles)),
            process_monitor: Mutex::new(process_stats::ProcessMonitor::new()),
            overlay_hotkey: OverlayHotkeyManager::new(),
            window_state_save_sequence: window_state_save_sequence.clone(),
        })
        .invoke_handler(tauri::generate_handler![
            quit_application,
            settings_file_exists,
            load_settings,
            save_settings,
            set_compact_window_mode,
            set_walkthrough_session_active,
            cancel_pending_window_state_saves,
            persist_overlay_window_state,
            trace_app_log,
            trace_window_layout_snapshot,
            save_compact_session,
            clear_compact_session,
            get_overlay_hotkey_status,
            reapply_overlay_hotkey,
            load_character,
            list_profiles,
            switch_profile,
            set_active_profile_build_file,
            detect_client_txt,
            pick_client_txt_path,
            list_build_files,
            load_build_info,
            load_flask_reminders,
            load_gem_reminders,
            load_gem_data,
            get_equipment_recommendation,
            reload_area_hints,
            save_area_catalog_dev_edit,
            start_watcher,
            stop_watcher,
            start_build_watcher,
            stop_build_watcher,
            set_active_build_watch,
            list_collection_tasks,
            set_collection_task_completed,
            get_dismissed_reminders,
            dismiss_flask_reminder,
            dismiss_gem_reminder,
            get_process_stats,
        ])
        .setup(|app| {
            log::info!(target: "overlay-rust-app", "setup started");
            let window = app.get_webview_window("main").expect("main window");
            apply_startup_window_state(&window);
            window_state::ensure_main_window_visible(&window);
            start_alt_click_gate(window.clone());
            let window_for_close = window.clone();
            let save_sequence = app.state::<AppState>().window_state_save_sequence.clone();
            let save_sequence_for_events = save_sequence.clone();
            window.on_window_event(move |event| match event {
                WindowEvent::Moved(_) | WindowEvent::Resized(_) => {
                    schedule_window_state_save(
                        window_for_close.clone(),
                        save_sequence_for_events.clone(),
                    );
                }
                WindowEvent::CloseRequested { api, .. } => {
                    if COMPACT_WINDOW_MODE.load(Ordering::Relaxed) {
                        persist_compact_ball_state(&window_for_close);
                    } else {
                        persist_current_window_state(&window_for_close);
                    }
                    api.prevent_close();
                    window_for_close.app_handle().exit(0);
                }
                _ => {}
            });
            setup_tray(app.handle()).map_err(|error| error.to_string())?;
            if let Ok(settings) = settings::load() {
                // Apply catalog display locale to the shared areas loader BEFORE
                // anything reads `read_areas_catalog`, otherwise the OnceLock
                // initialises with `zh-TW` and ignores the user's preference
                // until the next save.
                let locale = settings::effective_locale(&settings).to_string();
                storage::set_areas_loader_locale(&locale);
                let hotkey_status = app
                    .state::<AppState>()
                    .overlay_hotkey
                    .apply(app.handle(), &settings);
                log::debug!(
                    target: "overlay-rust-hotkey",
                    "startup apply registered={} enabled={}",
                    hotkey_status.registered,
                    hotkey_status.enabled
                );
            }
            std::thread::spawn(item_mod_data::preload);

            let profile_dir = ProfilesStore::profile_dir();
            {
                let state = app.state::<AppState>();
                let hints = state.hints.lock().map_err(|e| e.to_string())?.clone();
                *state.profiles.lock().map_err(|e| e.to_string())? =
                    ProfilesStore::load(profile_dir);
                if let Ok(mut settings) = settings::load() {
                    if !settings.build_file.trim().is_empty() {
                        let legacy = settings.build_file.clone();
                        {
                            let mut profiles = state.profiles.lock().map_err(|e| e.to_string())?;
                            let migrated = profiles.migrate_legacy_settings_build_file(&legacy);
                            log::debug!(
                                target: "overlay-rust-profiles",
                                "legacy settings.buildFile migration applied={migrated}"
                            );
                        }
                        settings.build_file.clear();
                        if let Err(error) = settings::save(&settings) {
                            log::warn!(
                                target: "overlay-rust-settings",
                                "failed to clear legacy settings.buildFile: {error}"
                            );
                        } else {
                            log::info!(target: "overlay-rust-settings", "cleared legacy settings.buildFile");
                        }
                    }
                }
                state
                    .collection_tasks
                    .lock()
                    .map_err(|e| e.to_string())?
                    .rebuild_definitions(&hints);
                let profiles = state.profiles.lock().map_err(|e| e.to_string())?;
                let profiles_state = profiles.list_state();
                log::info!(
                    target: "overlay-rust-profiles",
                    "loaded {} profile(s), active={}, activeBuildFile={}",
                    profiles_state.profiles.len(),
                    profiles_state.active_profile_name,
                    profiles_state.active_build_file
                );
                emit_profile_changed(app.handle(), &profiles);
            }

            log::info!(target: "overlay-rust-app", "setup complete");
            Ok(())
        })
        .run(tauri::generate_context!("tauri.conf.json"))
        .expect("error while running tauri application");
}

struct BdManagerState {
    build_watcher: Mutex<Option<BuildWatcher>>,
}

pub fn run_bd_manager() {
    if let Err(message) = paths::init_data_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }
    if let Err(message) = paths::init_config_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }

    if let Err(error) = app_log::init_for(app_log::AppLogKind::BdManager, false) {
        eprintln!("failed to initialize logging: {error}");
    }

    if let Err(error) = paths::ensure_build_drafts_dir() {
        log::warn!(
            target: "bd-rust-app",
            "ensure_build_drafts_dir failed: {error}"
        );
    }

    if let Ok(settings) = settings::load_bd_manager_settings() {
        let locale = settings.language.as_deref().unwrap_or("zh-TW");
        storage::set_areas_loader_locale(locale);
        log::info!(
            target: "bd-rust-app",
            "startup catalog locale={locale}"
        );
    }

    let build_files = load_build_files();
    log::info!(
        target: "bd-rust-app",
        "startup data_dir={} build_files={}",
        paths::data_dir().display(),
        build_files.len()
    );

    tauri::Builder::default()
        .manage(BdManagerState {
            build_watcher: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            trace_app_log,
            list_build_files,
            list_build_drafts,
            load_build_info,
            save_build_info,
            load_build_draft,
            save_build_draft,
            import_build_json,
            pick_and_import_build_json,
            convert_build_draft,
            publish_converted_build,
            load_areas_catalog_summary,
            load_gem_data,
            load_modifier_families,
            load_gear_catalog,
            load_bd_manager_settings,
            save_bd_manager_settings,
        ])
        .setup(|app| {
            let state = app.state::<BdManagerState>();
            let mut slot = state.build_watcher.lock().map_err(|e| e.to_string())?;
            log::info!(target: "bd-rust-watcher", "starting BD Manager build watcher");
            let watcher = BuildWatcher::start(app.handle().clone(), String::new())?;
            *slot = Some(watcher);
            log::info!(target: "bd-rust-app", "setup complete");
            Ok(())
        })
        .run(tauri::generate_context!("tauri.bd-manager.conf.json"))
        .expect("error while running BD Manager");
}

pub fn run_catalog_dev() {
    if let Err(message) = paths::init_data_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }
    if let Err(message) = paths::init_config_dir() {
        eprintln!("{message}");
        std::process::exit(1);
    }

    if let Err(error) = app_log::init_for(app_log::AppLogKind::CatalogDev, true) {
        eprintln!("failed to initialize logging: {error}");
    }

    log::info!(
        target: "catalog-dev-rust-app",
        "startup data_dir={}",
        paths::data_dir().display()
    );

    tauri::Builder::default()
        .manage(Arc::new(catalog_fetch_runner::CatalogFetchRunner::new()))
        .manage(Arc::new(catalog_process_runner::CatalogProcessRunner::new()))
        .manage(Arc::new(catalog_diff_runner::CatalogDiffRunner::new()))
        .manage(Arc::new(catalog_import_runner::CatalogImportRunner::new()))
        .invoke_handler(tauri::generate_handler![
            trace_app_log,
            load_catalog_dev_browse_summary,
            load_catalog_dev_browse_detail,
            catalog_fetch_runner::get_catalog_fetch_status,
            catalog_fetch_runner::get_catalog_fetch_manifest,
            catalog_fetch_runner::list_poe2db_staging_domains,
            catalog_fetch_runner::start_catalog_fetch,
            catalog_fetch_runner::stop_catalog_fetch,
            catalog_fetch_runner::clear_poe2db_staging,
            catalog_fetch_runner::get_catalog_fetch_run,
            catalog_fetch_runner::get_catalog_fetch_events,
            catalog_process_runner::get_catalog_process_status,
            catalog_process_runner::get_catalog_validation_summary,
            catalog_process_runner::list_poe2db_normalized_domains,
            catalog_process_runner::start_catalog_process,
            catalog_process_runner::clear_poe2db_normalized,
            catalog_process_runner::patch_normalized_localized,
            catalog_diff_runner::get_catalog_diff_status,
            catalog_diff_runner::get_catalog_diff_report,
            catalog_diff_runner::start_catalog_diff,
            catalog_diff_runner::clear_poe2db_diff,
            catalog_import_runner::get_catalog_import_status,
            catalog_import_runner::get_catalog_import_report,
            catalog_import_runner::start_catalog_import,
            catalog_import_runner::clear_poe2db_import,
            load_catalog_dev_settings,
            save_catalog_dev_settings,
        ])
        .setup(|_app| {
            log::info!(target: "catalog-dev-rust-app", "setup complete");
            Ok(())
        })
        .run(tauri::generate_context!("tauri.catalog-dev.conf.json"))
        .expect("error while running Catalog Dev");
}
