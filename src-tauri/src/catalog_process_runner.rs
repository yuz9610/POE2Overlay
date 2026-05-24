use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_fetch_runner::CatalogDomainStat;
use crate::catalog_pipeline_util::{
    clear_pipeline_dir_pair, ensure_pipeline_path, normalize_domains, normalize_locales,
    poe2db_normalized_dir, poe2db_normalized_dir_for, poe2db_staging_dir_for, resolve_repo_root,
};

const PROCESS_STATUS_FILE: &str = "process-status.json";
const VALIDATION_SUMMARY_FILE: &str = "validation-summary.json";
const PROCESS_SCRIPT: &str = "scripts/process_poe2db_catalog.mjs";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogProcessStatus {
    pub state: String,
    pub mode: String,
    pub phase: String,
    pub message: String,
    pub started_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub selected_domains: Vec<String>,
    #[serde(default)]
    pub selected_locales: Vec<String>,
    #[serde(default)]
    pub locale_count: i64,
    #[serde(default)]
    pub error_count: i64,
    #[serde(default)]
    pub warning_count: i64,
}

impl Default for CatalogProcessStatus {
    fn default() -> Self {
        Self {
            state: "idle".to_string(),
            mode: String::new(),
            phase: String::new(),
            message: String::new(),
            started_at: String::new(),
            updated_at: String::new(),
            selected_domains: Vec::new(),
            selected_locales: Vec::new(),
            locale_count: 0,
            error_count: 0,
            warning_count: 0,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartCatalogProcessRequest {
    pub smoke: bool,
    #[serde(default)]
    pub domains: Option<Vec<String>>,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogValidationIssue {
    pub level: String,
    pub domain: String,
    pub code: String,
    pub message: String,
    #[serde(default)]
    pub record_id: String,
    #[serde(default)]
    pub record_path: String,
    #[serde(default)]
    pub source_url: String,
    #[serde(default)]
    pub source_page: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogValidationSummary {
    pub schema_version: i64,
    pub generated_at: String,
    pub state: String,
    #[serde(default)]
    pub source_staging_dir: String,
    #[serde(default)]
    pub normalized_dir: String,
    #[serde(default)]
    pub domains: serde_json::Value,
    pub totals: CatalogValidationTotals,
    #[serde(default)]
    pub errors: Vec<CatalogValidationIssue>,
    #[serde(default)]
    pub warnings: Vec<CatalogValidationIssue>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogValidationTotals {
    pub error_count: i64,
    pub warning_count: i64,
    #[serde(default)]
    pub info_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogNormalizedDomainSummary {
    pub domain: String,
    pub record_count: u64,
    pub summary_label: String,
    pub locale_count: u64,
    pub stats: Vec<CatalogDomainStat>,
    pub sample_paths: Vec<String>,
}

pub struct CatalogProcessRunner {
    status: Mutex<CatalogProcessStatus>,
    thread: Mutex<Option<JoinHandle<()>>>,
}

impl CatalogProcessRunner {
    pub fn new() -> Self {
        Self {
            status: Mutex::new(CatalogProcessStatus::default()),
            thread: Mutex::new(None),
        }
    }

    fn set_status(&self, status: CatalogProcessStatus) {
        if let Ok(mut guard) = self.status.lock() {
            *guard = status;
        }
    }

    fn current_status(&self) -> CatalogProcessStatus {
        self.status
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }

    pub fn is_running(&self) -> bool {
        self.current_status().state == "running"
    }

    fn clear_finished_thread(&self) {
        let mut guard = match self.thread.lock() {
            Ok(guard) => guard,
            Err(_) => return,
        };
        if guard
            .as_ref()
            .is_some_and(|handle| handle.is_finished())
        {
            *guard = None;
        }
    }
}


fn resolve_process_paths(smoke: bool) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let repo_root = resolve_repo_root();
    let staging_dir = ensure_pipeline_path(poe2db_staging_dir_for(smoke));
    let normalized_dir = ensure_pipeline_path(poe2db_normalized_dir_for(smoke));
    fs::create_dir_all(&staging_dir).map_err(|error| error.to_string())?;
    fs::create_dir_all(&normalized_dir).map_err(|error| error.to_string())?;

    let script_path = ensure_pipeline_path(repo_root.join(PROCESS_SCRIPT));
    if !script_path.is_file() {
        return Err(format!(
            "process script not found: {}",
            script_path.display()
        ));
    }

    Ok((repo_root, staging_dir, normalized_dir, script_path))
}

fn read_json_file<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw).map_err(|error| format!("invalid JSON at {}: {error}", path.display()))
}


fn write_process_status_file(dir: &Path, status: &CatalogProcessStatus) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    let path = dir.join(PROCESS_STATUS_FILE);
    let payload = serde_json::to_string_pretty(status).map_err(|error| error.to_string())?;
    fs::write(path, format!("{payload}\n")).map_err(|error| error.to_string())
}

fn read_process_status_file(normalized_dir: &Path) -> Option<CatalogProcessStatus> {
    let path = normalized_dir.join(PROCESS_STATUS_FILE);
    read_json_file(&path).ok()
}

fn emit_status(app: &AppHandle, status: &CatalogProcessStatus) {
    let _ = app.emit("catalog-process-status-changed", status.clone());
}

fn now_timestamp() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

fn poll_status_file(
    normalized_dir: &Path,
    runner: &CatalogProcessRunner,
    app: &AppHandle,
    last_mtime: &mut Option<std::time::SystemTime>,
) {
    let path = normalized_dir.join(PROCESS_STATUS_FILE);
    let Ok(metadata) = fs::metadata(&path) else {
        return;
    };
    let Ok(modified) = metadata.modified() else {
        return;
    };
    if *last_mtime == Some(modified) {
        return;
    }
    *last_mtime = Some(modified);
    if let Some(status) = read_process_status_file(normalized_dir) {
        runner.set_status(status.clone());
        emit_status(app, &status);
    }
}

fn is_rust_placeholder_status(status: &CatalogProcessStatus) -> bool {
    status.state == "running"
        && status.phase == "init"
        && status.message.starts_with("Launching catalog process")
}

fn run_process_job(
    app: AppHandle,
    runner: Arc<CatalogProcessRunner>,
    request: StartCatalogProcessRequest,
) {
    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let locale_count = locales.len() as i64;

    let (repo_root, staging_dir, normalized_dir, script_path) = match resolve_process_paths(request.smoke) {
        Ok(paths) => paths,
        Err(message) => {
            let status = CatalogProcessStatus {
                state: "failed".to_string(),
                mode: mode.to_string(),
                phase: "init".to_string(),
                message,
                started_at: now_timestamp(),
                updated_at: now_timestamp(),
                selected_domains: domains.clone(),
                selected_locales: locales.clone(),
                locale_count,
                error_count: 0,
                warning_count: 0,
            };
            runner.set_status(status.clone());
            emit_status(&app, &status);
            return;
        }
    };

    if !staging_dir.is_dir() {
        let status = CatalogProcessStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "init".to_string(),
            message: format!("staging directory not found: {}", staging_dir.display()),
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            selected_domains: domains.clone(),
            selected_locales: locales.clone(),
            locale_count,
            error_count: 0,
            warning_count: 0,
        };
        runner.set_status(status.clone());
        emit_status(&app, &status);
        return;
    }

    let fail = |message: String| {
        let status = CatalogProcessStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "init".to_string(),
            message,
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            selected_domains: domains.clone(),
            selected_locales: locales.clone(),
            locale_count,
            error_count: 0,
            warning_count: 0,
        };
        runner.set_status(status.clone());
        emit_status(&app, &status);
    };

    let mut command = Command::new("node");
    command
        .current_dir(&repo_root)
        .arg(&script_path)
        .arg("--staging-dir")
        .arg(&staging_dir)
        .arg("--output-dir")
        .arg(&normalized_dir)
        .stderr(Stdio::piped());

    if request.smoke {
        command.arg("--smoke");
    }

    command.arg("--domains");
    for domain in &domains {
        command.arg(domain);
    }

    command.arg("--locales");
    for locale in &locales {
        command.arg(locale);
    }

    log::info!(
        target: "catalog-dev-rust-process",
        "starting process mode={mode} domains={} locales={} repo={} staging={} normalized={} script={}",
        domains.join(","),
        locales.join(","),
        repo_root.display(),
        staging_dir.display(),
        normalized_dir.display(),
        script_path.display()
    );

    let initial = CatalogProcessStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Launching catalog process".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        error_count: 0,
        warning_count: 0,
    };
    runner.set_status(initial.clone());
    emit_status(&app, &initial);

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            fail(error.to_string());
            return;
        }
    };

    let mut last_mtime = fs::metadata(normalized_dir.join(PROCESS_STATUS_FILE))
        .ok()
        .and_then(|metadata| metadata.modified().ok());
    use std::process::ExitStatus;

    let exit_status: ExitStatus = loop {
        poll_status_file(&normalized_dir, &runner, &app, &mut last_mtime);
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => thread::sleep(Duration::from_millis(400)),
            Err(error) => {
                fail(error.to_string());
                return;
            }
        }
    };

    poll_status_file(&normalized_dir, &runner, &app, &mut last_mtime);

    let mut stderr_text = String::new();
    if let Some(mut stderr) = child.stderr.take() {
        let _ = stderr.read_to_string(&mut stderr_text);
    }
    if !stderr_text.trim().is_empty() {
        log::warn!(
            target: "catalog-dev-rust-process",
            "node stderr: {}",
            stderr_text.trim()
        );
    }
    log::info!(
        target: "catalog-dev-rust-process",
        "node exit code={:?}",
        exit_status.code()
    );

    let mut final_status =
        read_process_status_file(&normalized_dir).unwrap_or_else(|| CatalogProcessStatus {
            state: "completed".to_string(),
            mode: mode.to_string(),
            phase: "done".to_string(),
            message: "Catalog process finished".to_string(),
            started_at: initial.started_at.clone(),
            updated_at: now_timestamp(),
            selected_domains: domains.clone(),
            selected_locales: locales.clone(),
            locale_count,
            error_count: 0,
            warning_count: 0,
        });

    if is_rust_placeholder_status(&final_status) {
        let exit_code = exit_status
            .code()
            .map(|code| code.to_string())
            .unwrap_or_else(|| "unknown".to_string());
        let detail = if stderr_text.trim().is_empty() {
            String::new()
        } else {
            format!(" stderr: {}", stderr_text.trim())
        };
        final_status.state = "failed".to_string();
        final_status.phase = "error".to_string();
        final_status.message = format!(
            "Process script exited before updating status (exit={exit_code}).{detail}"
        );
        final_status.updated_at = now_timestamp();
    } else if final_status.state == "running" {
        final_status.state = if exit_status.success() {
            "completed".to_string()
        } else {
            "failed".to_string()
        };
        final_status.phase = "done".to_string();
        final_status.updated_at = now_timestamp();
    }

    runner.set_status(final_status.clone());
    emit_status(&app, &final_status);
    log::info!(
        target: "catalog-dev-rust-process",
        "process finished state={} errors={} warnings={}",
        final_status.state,
        final_status.error_count,
        final_status.warning_count
    );
}

fn count_json_records(path: &Path) -> u64 {
    if !path.is_file() {
        return 0;
    }
    let Ok(raw) = fs::read_to_string(path) else {
        return 0;
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return 0;
    };
    value.as_array().map(|array| array.len() as u64).unwrap_or(0)
}

fn count_json_records_in_dir(dir: &Path) -> u64 {
    if !dir.is_dir() {
        return 0;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    entries
        .flatten()
        .filter(|entry| {
            entry
                .path()
                .extension()
                .and_then(|value| value.to_str())
                == Some("json")
        })
        .count() as u64
}

fn count_item_base_category_records(dir: &Path) -> u64 {
    if !dir.is_dir() {
        return 0;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        total += count_json_records(&path);
    }
    total
}

fn list_item_base_sample_paths(dir: &Path) -> Vec<String> {
    if !dir.is_dir() {
        return Vec::new();
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut paths = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        if let Some(name) = path.file_name().and_then(|value| value.to_str()) {
            paths.push(format!("item-bases/{name}"));
        }
        if paths.len() >= 5 {
            break;
        }
    }
    paths.sort();
    paths
}

#[tauri::command]
pub fn get_catalog_process_status(
    runner: State<'_, Arc<CatalogProcessRunner>>,
) -> Result<CatalogProcessStatus, String> {
    runner.clear_finished_thread();
    let normalized_dir = poe2db_normalized_dir();
    if runner.is_running() {
        return Ok(runner.current_status());
    }

    if let Some(status) = read_process_status_file(&normalized_dir) {
        runner.set_status(status.clone());
        return Ok(status);
    }

    Ok(runner.current_status())
}

#[tauri::command]
pub fn get_catalog_validation_summary() -> Result<Option<CatalogValidationSummary>, String> {
    let path = poe2db_normalized_dir().join(VALIDATION_SUMMARY_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    read_json_file(&path).map(Some)
}

fn normalized_locale_count(normalized_dir: &Path) -> u64 {
    let manifest_path = normalized_dir.join("clean-manifest.json");
    if let Ok(raw) = fs::read_to_string(&manifest_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(count) = json.get("localeCount").and_then(|v| v.as_u64()) {
                return count;
            }
            if let Some(locales) = json.get("selectedLocales").and_then(|v| v.as_array()) {
                return locales.len() as u64;
            }
        }
    }
    crate::catalog_pipeline_util::ALL_CATALOG_LOCALES.len() as u64
}

fn build_normalized_domain_summary(
    domain: &str,
    normalized_dir: &Path,
    locale_count: u64,
) -> CatalogNormalizedDomainSummary {
    match domain {
        "areas" => {
            let section_count = count_json_records_in_dir(&normalized_dir.join("areas/sections"));
            let map_count = count_json_records(&normalized_dir.join("areas/map-records.json"));
            let locales = locale_count.max(1);
            let stats = vec![
                CatalogDomainStat {
                    label: "sections".to_string(),
                    value: section_count,
                },
                CatalogDomainStat {
                    label: "maps".to_string(),
                    value: map_count,
                },
            ];
            let summary_label = format!(
                "{section_count} sections · {map_count} maps · {locales} 語系"
            );
            CatalogNormalizedDomainSummary {
                domain: domain.to_string(),
                record_count: map_count,
                summary_label,
                locale_count: locales,
                stats,
                sample_paths: vec![
                    "areas/sections/Act_1.json".to_string(),
                    "areas/map-records.json".to_string(),
                ],
            }
        }
        "skills" => {
            let record_count = count_json_records(&normalized_dir.join("skills/gems.json"));
            let summary_label = format!("{record_count} gems · {locale_count} 語系");
            CatalogNormalizedDomainSummary {
                domain: domain.to_string(),
                record_count,
                summary_label,
                locale_count,
                stats: vec![
                    CatalogDomainStat {
                        label: "gems".to_string(),
                        value: record_count,
                    },
                ],
                sample_paths: vec!["skills/gems.json".to_string()],
            }
        }
        "item-bases" => {
            let category_count =
                count_json_records_in_dir(&normalized_dir.join("item-bases"));
            let record_count =
                count_item_base_category_records(&normalized_dir.join("item-bases"));
            let summary_label =
                format!("{record_count} bases · {category_count} categories · {locale_count} 語系");
            CatalogNormalizedDomainSummary {
                domain: domain.to_string(),
                record_count,
                summary_label,
                locale_count,
                stats: vec![
                    CatalogDomainStat {
                        label: "categories".to_string(),
                        value: category_count,
                    },
                    CatalogDomainStat {
                        label: "bases".to_string(),
                        value: record_count,
                    },
                ],
                sample_paths: list_item_base_sample_paths(&normalized_dir.join("item-bases")),
            }
        }
        "modifiers" => {
            let family_count = count_json_records(&normalized_dir.join("modifiers/families.json"));
            let tier_count = count_json_records(&normalized_dir.join("modifiers/tiers.json"));
            let summary_label =
                format!("{family_count} families · {tier_count} tiers · {locale_count} 語系");
            CatalogNormalizedDomainSummary {
                domain: domain.to_string(),
                record_count: family_count,
                summary_label,
                locale_count,
                stats: vec![
                    CatalogDomainStat {
                        label: "families".to_string(),
                        value: family_count,
                    },
                    CatalogDomainStat {
                        label: "tiers".to_string(),
                        value: tier_count,
                    },
                ],
                sample_paths: vec![
                    "modifiers/families.json".to_string(),
                    "modifiers/tiers.json".to_string(),
                ],
            }
        }
        _ => CatalogNormalizedDomainSummary {
            domain: domain.to_string(),
            record_count: 0,
            summary_label: String::new(),
            locale_count,
            stats: Vec::new(),
            sample_paths: Vec::new(),
        },
    }
}

#[tauri::command]
pub fn list_poe2db_normalized_domains() -> Result<Vec<CatalogNormalizedDomainSummary>, String> {
    let normalized_dir = poe2db_normalized_dir();
    if !normalized_dir.is_dir() {
        return Ok(Vec::new());
    }

    let locale_count = normalized_locale_count(&normalized_dir);

    Ok(crate::catalog_pipeline_util::ALL_CATALOG_DOMAINS
        .iter()
        .map(|domain| build_normalized_domain_summary(domain, &normalized_dir, locale_count))
        .collect())
}

#[tauri::command]
pub fn start_catalog_process(
    app: AppHandle,
    runner: State<'_, Arc<CatalogProcessRunner>>,
    fetch_runner: State<'_, Arc<super::catalog_fetch_runner::CatalogFetchRunner>>,
    diff_runner: State<'_, Arc<super::catalog_diff_runner::CatalogDiffRunner>>,
    import_runner: State<'_, Arc<super::catalog_import_runner::CatalogImportRunner>>,
    request: StartCatalogProcessRequest,
) -> Result<CatalogProcessStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("catalog process is already running".to_string());
    }
    if fetch_runner.is_running() {
        return Err("catalog fetch is already running".to_string());
    }
    if diff_runner.is_running() {
        return Err("catalog diff is already running".to_string());
    }
    if import_runner.is_running() {
        return Err("catalog import is already running".to_string());
    }

    if runner
        .thread
        .lock()
        .map_err(|_| "catalog process runner lock poisoned".to_string())?
        .is_some()
    {
        return Err("catalog process is already running".to_string());
    }

    let runner_for_thread = Arc::clone(&runner);
    let app_for_thread = app.clone();
    let request_for_thread = request.clone();
    let handle = thread::spawn(move || {
        run_process_job(app_for_thread, runner_for_thread, request_for_thread)
    });

    *runner
        .thread
        .lock()
        .map_err(|_| "catalog process runner lock poisoned".to_string())? = Some(handle);

    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let status = CatalogProcessStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Queued catalog process".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains,
        selected_locales: locales.clone(),
        locale_count: locales.len() as i64,
        error_count: 0,
        warning_count: 0,
    };
    runner.set_status(status.clone());
    emit_status(&app, &status);
    Ok(status)
}

#[tauri::command]
pub fn clear_poe2db_normalized(
    app: AppHandle,
    runner: State<'_, Arc<CatalogProcessRunner>>,
) -> Result<CatalogProcessStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("cannot clear normalized while process is running".to_string());
    }

    let cleared = clear_pipeline_dir_pair(
        &poe2db_normalized_dir_for(false),
        &poe2db_normalized_dir_for(true),
    )?;
    let normalized_dir = poe2db_normalized_dir();
    let idle = CatalogProcessStatus {
        state: "idle".to_string(),
        message: if cleared > 0 {
            format!("Cleared {cleared} normalized entries")
        } else {
            "Normalized directory is already empty".to_string()
        },
        updated_at: now_timestamp(),
        ..CatalogProcessStatus::default()
    };
    write_process_status_file(&normalized_dir, &idle)?;
    runner.set_status(idle.clone());
    emit_status(&app, &idle);
    log::info!(
        target: "catalog-dev-rust-process",
        "cleared normalized entries={cleared}"
    );
    Ok(idle)
}

#[tauri::command]
pub fn patch_normalized_localized(
    runner: State<'_, Arc<CatalogProcessRunner>>,
    fetch_runner: State<'_, Arc<crate::catalog_fetch_runner::CatalogFetchRunner>>,
    diff_runner: State<'_, Arc<crate::catalog_diff_runner::CatalogDiffRunner>>,
    import_runner: State<'_, Arc<crate::catalog_import_runner::CatalogImportRunner>>,
    request: crate::catalog_normalized_patch::PatchNormalizedLocalizedRequest,
) -> Result<crate::catalog_normalized_patch::PatchNormalizedLocalizedResult, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("cannot patch normalized while process is running".to_string());
    }
    if fetch_runner.is_running() {
        return Err("cannot patch normalized while fetch is running".to_string());
    }
    if diff_runner.is_running() {
        return Err("cannot patch normalized while diff is running".to_string());
    }
    if import_runner.is_running() {
        return Err("cannot patch normalized while import is running".to_string());
    }

    crate::catalog_normalized_patch::patch_normalized_localized(request)
}

