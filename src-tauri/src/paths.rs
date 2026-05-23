use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();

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

/// Resolve and cache `data/`. Must run once at startup before any other module uses [`data_dir`].
pub fn init_data_dir() -> Result<(), String> {
    let dir = resolve_data_dir().ok_or_else(data_dir_not_found_message)?;
    DATA_DIR
        .set(dir)
        .map_err(|_| "data directory already initialized".to_string())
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

pub fn settings_file() -> PathBuf {
    data_dir().join("settings.json")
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

pub fn areas_file() -> Option<PathBuf> {
    data_file("areas.json")
}

pub fn season_rewards_file() -> Option<PathBuf> {
    data_file("season_rewards.json")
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
