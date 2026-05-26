use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();
static CONFIG_DIR: OnceLock<PathBuf> = OnceLock::new();

/// Paths relative to the process current working directory (for `cargo tauri dev` from repo root).
fn cwd_data_candidates() -> [PathBuf; 4] {
    [
        PathBuf::from("data"),
        PathBuf::from("../data"),
        PathBuf::from("../../data"),
        PathBuf::from("../../../data"),
    ]
}

fn exe_dir() -> Option<PathBuf> {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(Path::to_path_buf))
}

fn exe_adjacent_data_dir() -> Option<PathBuf> {
    exe_dir()
        .map(|dir| dir.join("data"))
        .filter(|path| path.is_dir())
}

fn resolve_data_dir() -> Option<PathBuf> {
    if let Some(path) = exe_adjacent_data_dir() {
        return Some(path);
    }

    cwd_data_candidates().into_iter().find(|path| path.is_dir())
}

fn data_dir_not_found_message() -> String {
    let exe_hint = exe_dir()
        .map(|dir| dir.join("data").display().to_string())
        .unwrap_or_else(|| "<exe>/data".to_string());
    let cwd_hints = cwd_data_candidates()
        .iter()
        .map(|path| path.display().to_string())
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "data 目录未找到，程序无法启动。\n\
         请将完整的 data 文件夹放在 exe 同级（例如 {exe_hint}），\n\
         或在开发时从项目根目录运行（已查找 CWD 相对路径：{cwd_hints}）。"
    )
}

/// Resolve and cache `data/`. Safe to call more than once (e.g. pipeline reimport after startup).
pub fn init_data_dir() -> Result<(), String> {
    if DATA_DIR.get().is_some() {
        return Ok(());
    }
    let dir = resolve_data_dir().ok_or_else(data_dir_not_found_message)?;
    let _ = DATA_DIR.set(dir);
    Ok(())
}

pub fn existing_data_dir() -> Option<PathBuf> {
    DATA_DIR.get().cloned().or_else(resolve_data_dir)
}

pub fn data_dir() -> PathBuf {
    DATA_DIR
        .get()
        .cloned()
        .expect("paths::init_data_dir must run before using data_dir()")
}

pub fn data_file(file_name: &str) -> Option<PathBuf> {
    existing_data_dir().and_then(|dir| {
        let path = dir.join(file_name);
        path.is_file().then_some(path)
    })
}

/// Legacy combined settings file under `data/`. Kept for one-time migration to
/// `config/overlay-settings.json`; new code must use the per-binary helpers
/// below (`overlay_settings_file()` / `bd_manager_settings_file()` / `catalog_dev_settings_file()`).
pub fn legacy_settings_file() -> PathBuf {
    data_dir().join("settings.json")
}

/// Candidate config dirs to search relative to CWD (dev: from repo root or src-tauri).
fn cwd_config_candidates() -> [PathBuf; 4] {
    [
        PathBuf::from("config"),
        PathBuf::from("../config"),
        PathBuf::from("../../config"),
        PathBuf::from("../../../config"),
    ]
}

fn exe_adjacent_config_dir() -> Option<PathBuf> {
    exe_dir().map(|dir| dir.join("config"))
}

/// Resolve `config/` directory: prefer exe-adjacent (release) → CWD candidates
/// (dev). Falls back to creating one next to the resolved `data/` directory so
/// settings always land in a stable, project-local location.
fn resolve_config_dir() -> PathBuf {
    if let Some(path) = exe_adjacent_config_dir() {
        if path.is_dir() {
            return path;
        }
    }

    if let Some(path) = cwd_config_candidates()
        .into_iter()
        .find(|path| path.is_dir())
    {
        return path;
    }

    if let Some(data) = existing_data_dir() {
        if let Some(parent) = data.parent() {
            return parent.join("config");
        }
        return data.join("..").join("config");
    }

    if let Some(exe) = exe_adjacent_config_dir() {
        return exe;
    }

    PathBuf::from("config")
}

/// Initialise (and create on disk if missing) the `config/` directory. Safe to
/// call repeatedly; first successful call is cached.
pub fn init_config_dir() -> Result<(), String> {
    if CONFIG_DIR.get().is_some() {
        return Ok(());
    }
    let dir = resolve_config_dir();
    fs::create_dir_all(&dir).map_err(|error| {
        format!(
            "config directory {} could not be created: {error}",
            dir.display()
        )
    })?;
    let _ = CONFIG_DIR.set(dir);
    Ok(())
}

pub fn config_dir() -> PathBuf {
    if let Some(dir) = CONFIG_DIR.get() {
        return dir.clone();
    }
    let dir = resolve_config_dir();
    let _ = fs::create_dir_all(&dir);
    let _ = CONFIG_DIR.set(dir.clone());
    dir
}

/// Overlay app settings file (post-I030-08); migrated from `data/settings.json`.
pub fn overlay_settings_file() -> PathBuf {
    config_dir().join("overlay-settings.json")
}

/// BD Manager binary settings file (UI locale only for now).
pub fn bd_manager_settings_file() -> PathBuf {
    config_dir().join("bd-manager-settings.json")
}

/// Catalog Dev binary settings file (UI locale only for now).
pub fn catalog_dev_settings_file() -> PathBuf {
    config_dir().join("catalog-dev-settings.json")
}

pub fn profile_dir() -> PathBuf {
    data_dir().join("profile")
}

pub fn profile_file(character_name: &str) -> PathBuf {
    profile_dir().join(format!(
        "{}.json",
        sanitize_profile_file_name(character_name)
    ))
}

pub fn sanitize_profile_file_name(name: &str) -> String {
    let sanitized: String = name
        .trim()
        .chars()
        .map(|ch| match ch {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            ch if ch.is_control() => '_',
            ch => ch,
        })
        .collect();
    let sanitized = sanitized.trim_matches([' ', '.']);
    if sanitized.is_empty() {
        "unknown".to_string()
    } else {
        sanitized.to_string()
    }
}

pub fn build_file(build_file: &str) -> Option<PathBuf> {
    let file_name = sanitize_build_json_file_name(build_file)?;
    existing_data_dir().and_then(|dir| {
        let path = dir.join("build").join(&file_name);
        path.is_file().then_some(path)
    })
}

pub fn build_file_path(build_file: &str) -> Option<PathBuf> {
    let file_name = sanitize_build_json_file_name(build_file)?;
    build_dir().map(|dir| dir.join(file_name))
}

pub fn build_dir() -> Option<PathBuf> {
    existing_data_dir().map(|dir| dir.join("build"))
}

pub fn build_drafts_dir() -> Option<PathBuf> {
    build_dir().map(|dir| dir.join(".drafts"))
}

fn sanitize_build_json_file_name(build_file: &str) -> Option<String> {
    let file_name = Path::new(build_file).file_name()?.to_str()?;
    if file_name != build_file || !file_name.ends_with(".json") {
        return None;
    }
    Some(file_name.to_string())
}

pub fn build_draft_file(build_file: &str) -> Option<PathBuf> {
    let file_name = sanitize_build_json_file_name(build_file)?;
    build_drafts_dir().map(|dir| dir.join(file_name))
}

pub fn ensure_build_drafts_dir() -> Result<PathBuf, String> {
    let dir = build_drafts_dir().ok_or_else(|| "build drafts directory not found".to_string())?;
    fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    Ok(dir)
}

/// Application log directory (sibling of `data/`).
pub fn log_dir() -> PathBuf {
    data_dir()
        .parent()
        .map(|parent| parent.join("logs"))
        .unwrap_or_else(|| PathBuf::from("logs"))
}
