use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::paths;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default)]
    pub client_txt_path: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub build_file: String,
    #[serde(default = "default_true")]
    pub show_when_no_hint: bool,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    #[serde(default)]
    pub dev_mode: bool,
    #[serde(default)]
    pub window_state: Option<WindowState>,
    #[serde(default = "default_true")]
    pub overlay_hotkey_enabled: bool,
    #[serde(default = "default_overlay_hotkey")]
    pub overlay_hotkey: String,
    #[serde(default = "default_true")]
    pub compact_area_hint_enabled: bool,
    #[serde(default = "default_compact_area_hint_duration_ms")]
    pub compact_area_hint_duration_ms: u32,
    #[serde(default)]
    pub compact_mode: bool,
    #[serde(default)]
    pub compact_ball_state: Option<WindowState>,
    #[serde(default)]
    pub compact_overlay_anchor_offset: Option<CompactOverlayAnchorOffset>,
    /// Catalog display locale (`zh-TW` / `zh-CN` / `en`). `None` means use the
    /// runtime default (`zh-TW`). I030 v1 does not auto-detect OS locale.
    #[serde(default)]
    pub locale: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompactOverlayAnchorOffset {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowState {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

fn default_true() -> bool {
    true
}

fn default_opacity() -> f64 {
    0.88
}

pub fn default_overlay_hotkey() -> String {
    "F6".to_string()
}

fn default_compact_area_hint_duration_ms() -> u32 {
    4_000
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            client_txt_path: detect_client_txt().unwrap_or_default(),
            build_file: String::new(),
            show_when_no_hint: true,
            opacity: default_opacity(),
            dev_mode: false,
            window_state: None,
            overlay_hotkey_enabled: true,
            overlay_hotkey: default_overlay_hotkey(),
            compact_area_hint_enabled: true,
            compact_area_hint_duration_ms: default_compact_area_hint_duration_ms(),
            compact_mode: false,
            compact_ball_state: None,
            compact_overlay_anchor_offset: None,
            locale: None,
        }
    }
}

/// Runtime catalog locale: settings value or `zh-TW` default.
pub fn effective_locale(settings: &AppSettings) -> &str {
    settings
        .locale
        .as_deref()
        .filter(|value| !value.is_empty())
        .unwrap_or("zh-TW")
}

fn settings_path() -> Result<PathBuf, Box<dyn std::error::Error>> {
    let dir = paths::data_dir();
    fs::create_dir_all(&dir)?;
    Ok(paths::settings_file())
}

pub fn settings_file_exists() -> bool {
    paths::settings_file().is_file()
}

pub fn load() -> Result<AppSettings, Box<dyn std::error::Error>> {
    let path = settings_path()?;
    if !path.is_file() {
        log::info!(target: "overlay-rust-settings", "no settings file, using defaults");
        return Ok(AppSettings::default());
    }
    let raw = fs::read_to_string(path)?;
    let settings = serde_json::from_str(&raw)?;
    log::debug!(target: "overlay-rust-settings", "loaded settings from disk");
    Ok(settings)
}

pub fn save(settings: &AppSettings) -> Result<(), Box<dyn std::error::Error>> {
    let path = settings_path()?;
    let raw = format!("{}\n", serde_json::to_string_pretty(settings)?);
    fs::write(path, raw)?;
    log::debug!(target: "overlay-rust-settings", "saved settings");
    Ok(())
}

fn log_window_state_option(event: &str, state: Option<&WindowState>) {
    match state {
        Some(state) => log::debug!(
            target: "overlay-rust-window",
            "{event} x={} y={} w={} h={}",
            state.x,
            state.y,
            state.width,
            state.height
        ),
        None => log::debug!(target: "overlay-rust-window", "{event} none"),
    }
}

pub fn save_user_settings(mut settings: AppSettings) -> Result<(), Box<dyn std::error::Error>> {
    settings.build_file.clear();
    if let Ok(existing) = load() {
        log_window_state_option(
            "save_user_settings preserve window_state from disk",
            existing.window_state.as_ref(),
        );
        log_window_state_option(
            "save_user_settings preserve compact_ball_state from disk",
            existing.compact_ball_state.as_ref(),
        );
        settings.window_state = existing.window_state;
        settings.compact_mode = existing.compact_mode;
        settings.compact_ball_state = existing.compact_ball_state;
        settings.compact_overlay_anchor_offset = existing.compact_overlay_anchor_offset;
        // locale comes from the incoming `settings` payload so SettingsPanel
        // can update it; existing value is only used when payload has none.
        if settings.locale.is_none() {
            settings.locale = existing.locale;
        }
    } else {
        log::debug!(target: "overlay-rust-window", "save_user_settings no existing settings file");
    }
    save(&settings)
}

pub fn save_compact_session(
    ball_state: WindowState,
    anchor_offset: CompactOverlayAnchorOffset,
) -> Result<(), Box<dyn std::error::Error>> {
    let mut settings = load().unwrap_or_default();
    settings.compact_mode = true;
    settings.compact_ball_state = Some(ball_state);
    settings.compact_overlay_anchor_offset = Some(anchor_offset);
    save(&settings)
}

pub fn clear_compact_session() -> Result<(), Box<dyn std::error::Error>> {
    let mut settings = load().unwrap_or_default();
    settings.compact_mode = false;
    settings.compact_ball_state = None;
    settings.compact_overlay_anchor_offset = None;
    save(&settings)
}

pub fn save_window_state(window_state: WindowState) -> Result<(), Box<dyn std::error::Error>> {
    log::debug!(
        target: "overlay-rust-window",
        "save_window_state write x={} y={} w={} h={}",
        window_state.x,
        window_state.y,
        window_state.width,
        window_state.height
    );
    let mut settings = load().unwrap_or_default();
    settings.window_state = Some(window_state);
    save(&settings)
}

pub fn detect_client_txt() -> Option<String> {
    let candidates = [
        r"C:\Program Files (x86)\Grinding Gear Games\Path of Exile 2\logs\Client.txt",
        r"C:\Program Files\Grinding Gear Games\Path of Exile 2\logs\Client.txt",
        r"D:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt",
        r"C:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt",
        r"E:\SteamLibrary\steamapps\common\Path of Exile 2\logs\Client.txt",
    ];
    for path in candidates {
        if PathBuf::from(path).is_file() {
            log::debug!(target: "overlay-rust-settings", "detected Client.txt at {path}");
            return Some(path.to_string());
        }
    }
    log::debug!(target: "overlay-rust-settings", "Client.txt not found in default locations");
    None
}
