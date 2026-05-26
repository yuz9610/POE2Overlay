use std::fs;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::paths;

/// Build JSON schema version supported by Overlay / BD Manager runtime.
/// Legacy v2 is no longer accepted at runtime; the agent migrated existing
/// `data/build/*.json` files to 1.0 in I030-09.
pub const SUPPORTED_BUILD_SCHEMA_VERSION: &str = "1.0";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildInfo {
    /// Must be `"1.0"`. Stored as a string per the 1.0 contract.
    #[serde(default)]
    pub schema_version: String,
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
    /// Stable area id (poe2db page slug), e.g. `Clearfell`.
    #[serde(default)]
    pub area_ref: String,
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
    let info: BuildInfo = serde_json::from_str(&raw)?;
    if info.schema_version != SUPPORTED_BUILD_SCHEMA_VERSION {
        return Err(format!(
            "unsupported build schemaVersion {:?} in {} (expected {:?})",
            info.schema_version, normalized_build_file, SUPPORTED_BUILD_SCHEMA_VERSION
        )
        .into());
    }
    Ok(Some(info))
}

pub fn save_build_info(build_file: &str, build: &BuildInfo) -> Result<(), String> {
    let normalized_build_file = build_file.trim();
    if normalized_build_file.is_empty() {
        return Err("build file name is required".to_string());
    }
    if build.name.trim().is_empty() {
        return Err("build name is required".to_string());
    }
    if build.schema_version != SUPPORTED_BUILD_SCHEMA_VERSION {
        return Err(format!(
            "unsupported build schemaVersion {:?} (expected {:?})",
            build.schema_version, SUPPORTED_BUILD_SCHEMA_VERSION
        ));
    }
    let path = paths::build_file_path(normalized_build_file)
        .ok_or_else(|| format!("invalid build file: {normalized_build_file}"))?;

    log::info!(
        target: "bd-rust-build",
        "save_build_info file={normalized_build_file}"
    );
    let raw = format!(
        "{}\n",
        serde_json::to_string_pretty(&build).map_err(|error| error.to_string())?
    );
    fs::write(&path, raw.as_bytes()).map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_info_deserializes_one_zero_schema() {
        let raw = r#"{
            "schemaVersion": "1.0",
            "id": "demo",
            "name": "Demo",
            "gameVersion": "0.4",
            "language": "zh-TW",
            "tags": [],
            "overview": "",
            "stages": [],
            "extraHints": [
                { "areaRef": "Clearfell", "hint": "demo" }
            ]
        }"#;
        let info: BuildInfo = serde_json::from_str(raw).expect("parse 1.0 build");
        assert_eq!(info.schema_version, "1.0");
        assert_eq!(info.extra_hints.len(), 1);
        assert_eq!(info.extra_hints[0].area_ref, "Clearfell");
    }

    #[test]
    fn build_info_serialize_round_trip_one_zero() {
        let build = BuildInfo {
            schema_version: SUPPORTED_BUILD_SCHEMA_VERSION.to_string(),
            id: "demo".to_string(),
            name: "Demo".to_string(),
            game_version: String::new(),
            language: String::new(),
            source: None,
            character: None,
            tags: Vec::new(),
            overview: String::new(),
            stages: Vec::new(),
            extra_hints: vec![BuildExtraHint {
                area_ref: "Clearfell".to_string(),
                hint: "demo".to_string(),
            }],
        };
        let raw = serde_json::to_string(&build).expect("serialize");
        assert!(raw.contains("\"schemaVersion\":\"1.0\""));
        assert!(raw.contains("\"areaRef\":\"Clearfell\""));
        assert!(!raw.contains("\"name\":\"Clearfell\""));
    }
}
