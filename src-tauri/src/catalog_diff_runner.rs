use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_baseline_export;
use crate::catalog_pipeline_util::{normalize_domains, normalize_locales};
use crate::catalog_pipeline_util::{
    clear_pipeline_dir_pair, ensure_pipeline_path, poe2db_diff_dir, poe2db_diff_dir_for,
    poe2db_normalized_dir_for, pipeline_data_dir, resolve_repo_root,
};

const DIFF_STATUS_FILE: &str = "diff-status.json";
const DIFF_REPORT_FILE: &str = "diff-report.json";
const BASELINE_SNAPSHOT_FILE: &str = "baseline-snapshot.json";
const DIFF_SCRIPT: &str = "scripts/diff_poe2db_catalog.mjs";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDiffStatus {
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
    pub import_gate: String,
    #[serde(default)]
    pub error_count: i64,
    #[serde(default)]
    pub warning_count: i64,
    #[serde(default)]
    pub info_count: i64,
}

impl Default for CatalogDiffStatus {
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
            import_gate: String::new(),
            error_count: 0,
            warning_count: 0,
            info_count: 0,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartCatalogDiffRequest {
    pub smoke: bool,
    #[serde(default)]
    pub domains: Option<Vec<String>>,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDiffTotals {
    pub error_count: i64,
    pub warning_count: i64,
    #[serde(default)]
    pub info_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDiffChange {
    pub domain: String,
    pub kind: String,
    pub severity: String,
    pub code: String,
    #[serde(default)]
    pub record_id: String,
    pub message: String,
    #[serde(default)]
    pub details: serde_json::Value,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDiffReport {
    pub schema_version: i64,
    pub generated_at: String,
    pub import_gate: String,
    pub validation_state: String,
    pub baseline_source: String,
    pub selected_domains: Vec<String>,
    pub selected_locales: Vec<String>,
    #[serde(default)]
    pub locale_count: i64,
    pub totals: CatalogDiffTotals,
    #[serde(default)]
    pub blocking_issues: Vec<CatalogDiffChange>,
    #[serde(default)]
    pub changes: Vec<CatalogDiffChange>,
}

pub struct CatalogDiffRunner {
    status: Mutex<CatalogDiffStatus>,
    thread: Mutex<Option<JoinHandle<()>>>,
}

impl CatalogDiffRunner {
    pub fn new() -> Self {
        Self {
            status: Mutex::new(CatalogDiffStatus::default()),
            thread: Mutex::new(None),
        }
    }

    fn set_status(&self, status: CatalogDiffStatus) {
        if let Ok(mut guard) = self.status.lock() {
            *guard = status;
        }
    }

    fn current_status(&self) -> CatalogDiffStatus {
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


fn resolve_diff_paths(smoke: bool) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let repo_root = resolve_repo_root();
    let data_dir = pipeline_data_dir();

    let diff_dir = ensure_pipeline_path(poe2db_diff_dir_for(smoke));
    fs::create_dir_all(&diff_dir).map_err(|error| error.to_string())?;

    let normalized_dir = ensure_pipeline_path(poe2db_normalized_dir_for(smoke));
    let script_path = ensure_pipeline_path(repo_root.join(DIFF_SCRIPT));
    if !script_path.is_file() {
        return Err(format!("diff script not found: {}", script_path.display()));
    }

    Ok((repo_root, diff_dir, normalized_dir, script_path, data_dir))
}

fn read_json_file<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw).map_err(|error| error.to_string())
}

fn read_diff_status_file(diff_dir: &Path) -> Option<CatalogDiffStatus> {
    let path = diff_dir.join(DIFF_STATUS_FILE);
    read_json_file(&path).ok()
}

fn write_diff_status_file(diff_dir: &Path, status: &CatalogDiffStatus) -> Result<(), String> {
    let path = diff_dir.join(DIFF_STATUS_FILE);
    let mut value = serde_json::to_value(status).map_err(|error| error.to_string())?;
    if let Some(obj) = value.as_object_mut() {
        obj.insert(
            "updatedAt".to_string(),
            serde_json::Value::String(chrono::Utc::now().to_rfc3339()),
        );
    }
    let text = serde_json::to_string_pretty(&value).map_err(|error| error.to_string())?;
    fs::write(path, format!("{text}\n")).map_err(|error| error.to_string())
}

fn now_timestamp() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn emit_status(app: &AppHandle, status: &CatalogDiffStatus) {
    let _ = app.emit("catalog-diff-status-changed", status);
}

fn poll_status_file(
    diff_dir: &Path,
    runner: &CatalogDiffRunner,
    app: &AppHandle,
    last_mtime: &mut Option<std::time::SystemTime>,
) {
    let path = diff_dir.join(DIFF_STATUS_FILE);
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
    if let Some(status) = read_diff_status_file(diff_dir) {
        runner.set_status(status.clone());
        emit_status(app, &status);
    }
}

fn run_diff_job(
    app: AppHandle,
    runner: Arc<CatalogDiffRunner>,
    request: StartCatalogDiffRequest,
) {
    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let locale_count = locales.len() as i64;

    let fail = |runner: &CatalogDiffRunner, message: String| {
        let status = CatalogDiffStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "init".to_string(),
            message,
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            selected_domains: domains.clone(),
            selected_locales: locales.clone(),
            locale_count,
            import_gate: "blocked".to_string(),
            error_count: 0,
            warning_count: 0,
            info_count: 0,
        };
        runner.set_status(status.clone());
        emit_status(&app, &status);
    };

    let (repo_root, diff_dir, normalized_dir, script_path, _data_dir) = match resolve_diff_paths(request.smoke) {
        Ok(paths) => paths,
        Err(message) => {
            fail(&runner, message);
            return;
        }
    };

    let baseline_path = diff_dir.join(BASELINE_SNAPSHOT_FILE);
    let initial = CatalogDiffStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "export-baseline".to_string(),
        message: "Exporting catalog.db baseline snapshot".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        import_gate: String::new(),
        error_count: 0,
        warning_count: 0,
        info_count: 0,
    };
    runner.set_status(initial.clone());
    emit_status(&app, &initial);
    let _ = write_diff_status_file(&diff_dir, &initial);

    if let Err(message) = catalog_baseline_export::export_catalog_baseline_to_file(&baseline_path) {
        fail(&runner, message);
        return;
    }

    let mut command = Command::new("node");
    command
        .current_dir(&repo_root)
        .arg(&script_path)
        .arg("--baseline-snapshot")
        .arg(&baseline_path)
        .arg("--normalized-dir")
        .arg(&normalized_dir)
        .arg("--output-dir")
        .arg(&diff_dir)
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
        target: "catalog-dev-rust-diff",
        "starting diff mode={mode} domains={} locales={} repo={} diff={} normalized={}",
        domains.join(","),
        locales.join(","),
        repo_root.display(),
        diff_dir.display(),
        normalized_dir.display()
    );

    let launch_status = CatalogDiffStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Launching catalog diff".to_string(),
        started_at: initial.started_at.clone(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        import_gate: String::new(),
        error_count: 0,
        warning_count: 0,
        info_count: 0,
    };
    runner.set_status(launch_status.clone());
    emit_status(&app, &launch_status);

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            fail(&runner, error.to_string());
            return;
        }
    };

    let mut last_mtime = fs::metadata(diff_dir.join(DIFF_STATUS_FILE))
        .ok()
        .and_then(|metadata| metadata.modified().ok());

    use std::process::ExitStatus;
    let exit_status: ExitStatus = loop {
        poll_status_file(&diff_dir, &runner, &app, &mut last_mtime);
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => thread::sleep(Duration::from_millis(400)),
            Err(error) => {
                fail(&runner, error.to_string());
                return;
            }
        }
    };

    poll_status_file(&diff_dir, &runner, &app, &mut last_mtime);

    let mut stderr_text = String::new();
    if let Some(mut stderr) = child.stderr.take() {
        let _ = stderr.read_to_string(&mut stderr_text);
    }

    let mut final_status = read_diff_status_file(&diff_dir).unwrap_or_else(|| CatalogDiffStatus {
        state: "completed".to_string(),
        mode: mode.to_string(),
        phase: "done".to_string(),
        message: "Catalog diff finished".to_string(),
        started_at: initial.started_at.clone(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        import_gate: "passed".to_string(),
        error_count: 0,
        warning_count: 0,
        info_count: 0,
    });

    if final_status.state == "running" {
        final_status.state = if exit_status.success() {
            "completed".to_string()
        } else {
            "failed".to_string()
        };
        final_status.phase = "done".to_string();
        final_status.updated_at = now_timestamp();
    }

    if !exit_status.success() && final_status.import_gate.is_empty() {
        final_status.import_gate = "blocked".to_string();
    }

    runner.set_status(final_status.clone());
    emit_status(&app, &final_status);
    log::info!(
        target: "catalog-dev-rust-diff",
        "diff finished state={} import_gate={} errors={} warnings={}",
        final_status.state,
        final_status.import_gate,
        final_status.error_count,
        final_status.warning_count
    );
}

#[tauri::command]
pub fn get_catalog_diff_status(
    runner: State<'_, Arc<CatalogDiffRunner>>,
) -> Result<CatalogDiffStatus, String> {
    runner.clear_finished_thread();
    let diff_dir = poe2db_diff_dir();
    if runner.is_running() {
        return Ok(runner.current_status());
    }

    if let Some(status) = read_diff_status_file(&diff_dir) {
        runner.set_status(status.clone());
        return Ok(status);
    }

    Ok(runner.current_status())
}

#[tauri::command]
pub fn get_catalog_diff_report() -> Result<Option<CatalogDiffReport>, String> {
    let path = poe2db_diff_dir().join(DIFF_REPORT_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    read_json_file(&path).map(Some)
}

#[tauri::command]
pub fn start_catalog_diff(
    app: AppHandle,
    runner: State<'_, Arc<CatalogDiffRunner>>,
    fetch_runner: State<'_, Arc<super::catalog_fetch_runner::CatalogFetchRunner>>,
    process_runner: State<'_, Arc<super::catalog_process_runner::CatalogProcessRunner>>,
    import_runner: State<'_, Arc<super::catalog_import_runner::CatalogImportRunner>>,
    request: StartCatalogDiffRequest,
) -> Result<CatalogDiffStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("catalog diff is already running".to_string());
    }
    if fetch_runner.is_running() {
        return Err("catalog fetch is already running".to_string());
    }
    if process_runner.is_running() {
        return Err("catalog process is already running".to_string());
    }
    if import_runner.is_running() {
        return Err("catalog import is already running".to_string());
    }

    if runner
        .thread
        .lock()
        .map_err(|_| "catalog diff runner lock poisoned".to_string())?
        .is_some()
    {
        return Err("catalog diff is already running".to_string());
    }

    let runner_for_thread = Arc::clone(&runner);
    let app_for_thread = app.clone();
    let request_for_thread = request.clone();
    let handle = thread::spawn(move || {
        run_diff_job(app_for_thread, runner_for_thread, request_for_thread)
    });

    *runner
        .thread
        .lock()
        .map_err(|_| "catalog diff runner lock poisoned".to_string())? = Some(handle);

    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let status = CatalogDiffStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Queued catalog diff".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains,
        selected_locales: locales.clone(),
        locale_count: locales.len() as i64,
        import_gate: String::new(),
        error_count: 0,
        warning_count: 0,
        info_count: 0,
    };
    runner.set_status(status.clone());
    emit_status(&app, &status);
    Ok(status)
}

#[tauri::command]
pub fn clear_poe2db_diff(
    app: AppHandle,
    runner: State<'_, Arc<CatalogDiffRunner>>,
) -> Result<CatalogDiffStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("cannot clear diff while diff is running".to_string());
    }

    let cleared = clear_pipeline_dir_pair(
        &poe2db_diff_dir_for(false),
        &poe2db_diff_dir_for(true),
    )?;
    let diff_dir = poe2db_diff_dir();
    let idle = CatalogDiffStatus {
        state: "idle".to_string(),
        message: if cleared > 0 {
            format!("Cleared {cleared} diff entries")
        } else {
            "Diff directory is already empty".to_string()
        },
        updated_at: now_timestamp(),
        ..CatalogDiffStatus::default()
    };
    write_diff_status_file(&diff_dir, &idle)?;
    runner.set_status(idle.clone());
    emit_status(&app, &idle);
    log::info!(target: "catalog-dev-rust-diff", "cleared diff entries={cleared}");
    Ok(idle)
}

