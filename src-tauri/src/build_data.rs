use std::fs;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::paths;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildInfo {
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub game_version: String,
    #[serde(default)]
    pub language: String,
    #[serde(default)]
    pub source: Option<BuildSource>,
    #[serde(default)]
    pub character: Option<BuildCharacter>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub overview: String,
    /// Legacy v1 root gear; retained on read for frontend migration, cleared before save.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[allow(dead_code)]
    pub gear: Vec<Value>,
    #[serde(default)]
    pub stages: Vec<Value>,
    #[serde(default, rename = "extraHints")]
    pub extra_hints: Vec<BuildExtraHint>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildSource {
    #[serde(default)]
    pub site: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildCharacter {
    #[serde(default)]
    pub classes: Vec<String>,
    #[serde(default)]
    pub ascendancies: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildExtraHint {
    pub name: String,
    pub hint: String,
}

pub fn list_build_files() -> Vec<String> {
    let Some(build_dir) = paths::build_dir() else {
        return Vec::new();
    };
    let Ok(entries) = fs::read_dir(build_dir) else {
        return Vec::new();
    };
    let mut files: Vec<String> = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
                return None;
            }
            path.file_name()?.to_str().map(ToString::to_string)
        })
        .collect();
    files.sort();
    files
}

pub fn load_build_info(build_file: &str) -> Result<Option<BuildInfo>, Box<dyn std::error::Error>> {
    let normalized_build_file = build_file.trim();
    if normalized_build_file.is_empty() {
        return Ok(None);
    }
    let path = paths::build_file_path(normalized_build_file)
        .ok_or_else(|| format!("invalid build file: {normalized_build_file}"))?;
    let raw = fs::read_to_string(path)?;
    Ok(Some(serde_json::from_str(&raw)?))
}

pub fn save_build_info(build_file: &str, build: &BuildInfo) -> Result<(), String> {
    let normalized_build_file = build_file.trim();
    if normalized_build_file.is_empty() {
        return Err("build file name is required".to_string());
    }
    if build.name.trim().is_empty() {
        return Err("build name is required".to_string());
    }
    let path = paths::build_file_path(normalized_build_file)
        .ok_or_else(|| format!("invalid build file: {normalized_build_file}"))?;

    log::info!(
        target: "bd-rust-build",
        "save_build_info file={normalized_build_file}"
    );
    let mut to_save = build.clone();
    to_save.gear.clear();
    let raw = format!(
        "{}\n",
        serde_json::to_string_pretty(&to_save).map_err(|error| error.to_string())?
    );
    fs::write(&path, raw.as_bytes()).map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_info_deserializes_schema_version() {
        let raw = r#"{"schemaVersion":1,"name":"test","extraHints":[]}"#;
        let info: BuildInfo = serde_json::from_str(raw).expect("parse build");
        assert_eq!(info.schema_version, 1);
        assert_eq!(info.name, "test");
    }

    #[test]
    fn build_info_deserializes_legacy_root_gear() {
        let raw = r#"{"schemaVersion":1,"name":"test","gear":[{"id":"bow","slot":"weapon"}],"stages":[],"extraHints":[]}"#;
        let info: BuildInfo = serde_json::from_str(raw).expect("parse build");
        assert_eq!(info.gear.len(), 1);
        assert_eq!(info.gear[0]["id"], "bow");
    }

    #[test]
    fn build_info_save_omits_legacy_root_gear() {
        let build = BuildInfo {
            schema_version: 2,
            id: "demo".to_string(),
            name: "Demo".to_string(),
            game_version: String::new(),
            language: String::new(),
            source: None,
            character: None,
            tags: Vec::new(),
            overview: String::new(),
            gear: vec![serde_json::json!({"id": "legacy"})],
            stages: Vec::new(),
            extra_hints: Vec::new(),
        };
        let mut to_save = build.clone();
        to_save.gear.clear();
        let raw = serde_json::to_string(&to_save).expect("serialize");
        assert!(!raw.contains("\"gear\""));
    }

    #[test]
    fn build_info_ipc_includes_legacy_root_gear_when_present() {
        let raw = r#"{"schemaVersion":1,"name":"test","gear":[{"id":"bow"}],"stages":[],"extraHints":[]}"#;
        let info: BuildInfo = serde_json::from_str(raw).expect("parse build");
        let ipc = serde_json::to_string(&info).expect("serialize ipc");
        assert!(ipc.contains("\"gear\""));
    }
}
