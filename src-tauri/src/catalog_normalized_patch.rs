use std::path::PathBuf;
use std::process::{Command, Stdio};

use serde::{Deserialize, Serialize};

use crate::catalog_pipeline_util::poe2db_normalized_dir;
use crate::catalog_pipeline_util::{join_ps_string_array, normalize_locales};
use crate::catalog_process_runner::CatalogValidationSummary;
use crate::paths;

const PATCH_SCRIPT: &str = "scripts/poe2db/patch_poe2db_normalized_locale.mjs";

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchNormalizedLocalizedRequest {
    pub domain: String,
    pub record_id: String,
    pub field: String,
    pub locale: String,
    pub value: String,
    #[serde(default)]
    pub tier_row_key: String,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchNormalizedLocalizedResult {
    pub ok: bool,
    #[serde(default)]
    pub error: String,
    #[serde(default)]
    pub patch: PatchNormalizedPatchInfo,
    #[serde(default)]
    pub validation_summary: Option<CatalogValidationSummary>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchNormalizedPatchInfo {
    #[serde(default)]
    pub relative_path: String,
    #[serde(default)]
    pub patched_count: i64,
}

fn resolve_node() -> String {
    "node".to_string()
}

fn repo_root() -> PathBuf {
    paths::data_dir()
        .parent()
        .map(|parent| parent.to_path_buf())
        .unwrap_or_else(|| PathBuf::from("."))
}

pub fn patch_normalized_localized(
    request: PatchNormalizedLocalizedRequest,
) -> Result<PatchNormalizedLocalizedResult, String> {
    let repo_root = repo_root();
    let script_path = repo_root.join(PATCH_SCRIPT);
    if !script_path.is_file() {
        return Err(format!("patch script not found: {}", script_path.display()));
    }

    let normalized_dir = poe2db_normalized_dir();
    let locales = normalize_locales(request.locales.as_deref());
    let node = resolve_node();

    let mut command = Command::new(&node);
    command
        .current_dir(&repo_root)
        .arg(&script_path)
        .arg("--normalized-dir")
        .arg(&normalized_dir)
        .arg("--domain")
        .arg(&request.domain)
        .arg("--record-id")
        .arg(&request.record_id)
        .arg("--field")
        .arg(&request.field)
        .arg("--locale")
        .arg(&request.locale)
        .arg("--value")
        .arg(&request.value)
        .arg("--locales")
        .arg(join_ps_string_array(&locales))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    if !request.tier_row_key.is_empty() {
        command.arg("--tier-row-key").arg(&request.tier_row_key);
    }

    let output = command
        .output()
        .map_err(|error| format!("failed to run patch script: {error}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() {
        if let Ok(parsed) = serde_json::from_str::<PatchNormalizedLocalizedResult>(&stderr) {
            return Err(if parsed.error.is_empty() {
                "patch script failed".to_string()
            } else {
                parsed.error
            });
        }
        return Err(if stderr.is_empty() {
            format!("patch script failed: {stdout}")
        } else {
            stderr
        });
    }

    serde_json::from_str(&stdout).map_err(|error| format!("invalid patch script output: {error}"))
}
