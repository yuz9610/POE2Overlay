use std::fs;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::paths;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildInfo {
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
    let path = paths::build_file(normalized_build_file)
        .ok_or_else(|| format!("build json not found: {build_file}"))?;
    let raw = fs::read_to_string(path)?;
    Ok(Some(serde_json::from_str(&raw)?))
}
