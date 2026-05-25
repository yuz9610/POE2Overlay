use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_baseline_export;
use crate::catalog_pipeline_util::{
    catalog_candidate_db_path, clear_pipeline_dir_pair, ensure_pipeline_path, poe2db_diff_dir,
    poe2db_diff_dir_for, runtime_catalog_db_path,
};
use crate::catalog_pipeline_util::{normalize_domains, normalize_locales};

const DIFF_STATUS_FILE: &str = "diff-status.json";
const DIFF_REPORT_FILE: &str = "diff-report.json";
const BASELINE_SNAPSHOT_FILE: &str = "baseline-snapshot.json";
const CANDIDATE_SNAPSHOT_FILE: &str = "candidate-snapshot.json";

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
        if guard.as_ref().is_some_and(|handle| handle.is_finished()) {
            *guard = None;
        }
    }
}

fn resolve_diff_paths(smoke: bool) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let diff_dir = ensure_pipeline_path(poe2db_diff_dir_for(smoke));
    fs::create_dir_all(&diff_dir).map_err(|error| error.to_string())?;

    let runtime_db = ensure_pipeline_path(runtime_catalog_db_path());
    let candidate_db = ensure_pipeline_path(catalog_candidate_db_path());

    Ok((
        diff_dir.clone(),
        runtime_db,
        candidate_db,
        diff_dir.join(CANDIDATE_SNAPSHOT_FILE),
    ))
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

fn relative_path(path: &Path) -> String {
    let root = crate::catalog_pipeline_util::resolve_repo_root();
    path.strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn domain_value(snapshot: &serde_json::Value, domain: &str) -> serde_json::Value {
    let key = if domain == "item-bases" {
        "itemBases"
    } else {
        domain
    };
    snapshot
        .get("domains")
        .and_then(|domains| domains.get(key))
        .cloned()
        .unwrap_or(serde_json::Value::Null)
}

fn domain_count(value: &serde_json::Value, domain: &str) -> i64 {
    match domain {
        "areas" => value
            .get("maps")
            .and_then(|rows| rows.as_array())
            .map(|rows| rows.len() as i64)
            .unwrap_or(0),
        "skills" => value
            .get("gems")
            .and_then(|rows| rows.as_array())
            .map(|rows| rows.len() as i64)
            .unwrap_or(0),
        "item-bases" => value
            .get("bases")
            .and_then(|rows| rows.as_array())
            .map(|rows| rows.len() as i64)
            .unwrap_or(0),
        "modifiers" => value
            .get("tiers")
            .and_then(|rows| rows.as_array())
            .map(|rows| rows.len() as i64)
            .unwrap_or(0),
        _ => 0,
    }
}

fn run_diff_job(app: AppHandle, runner: Arc<CatalogDiffRunner>, request: StartCatalogDiffRequest) {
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

    let (diff_dir, runtime_db, candidate_db, candidate_snapshot_path) =
        match resolve_diff_paths(request.smoke) {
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
        message: "Exporting runtime and candidate catalog.db snapshots".to_string(),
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

    if !runtime_db.is_file() {
        fail(
            &runner,
            format!("runtime catalog.db not found: {}", runtime_db.display()),
        );
        return;
    }
    if !candidate_db.is_file() {
        fail(
            &runner,
            format!("candidate catalog.db not found: {}", candidate_db.display()),
        );
        return;
    }

    let runtime_snapshot = match catalog_baseline_export::export_catalog_baseline(&runtime_db) {
        Ok(snapshot) => snapshot,
        Err(message) => {
            fail(&runner, message);
            return;
        }
    };
    let candidate_snapshot = match catalog_baseline_export::export_catalog_baseline(&candidate_db) {
        Ok(snapshot) => snapshot,
        Err(message) => {
            fail(&runner, message);
            return;
        }
    };
    let runtime_json = match serde_json::to_value(&runtime_snapshot) {
        Ok(value) => value,
        Err(error) => {
            fail(&runner, error.to_string());
            return;
        }
    };
    let candidate_json = match serde_json::to_value(&candidate_snapshot) {
        Ok(value) => value,
        Err(error) => {
            fail(&runner, error.to_string());
            return;
        }
    };
    if let Some(parent) = baseline_path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Err(error) = fs::write(
        &baseline_path,
        format!(
            "{}\n",
            serde_json::to_string_pretty(&runtime_json).unwrap_or_default()
        ),
    ) {
        fail(&runner, error.to_string());
        return;
    }
    if let Err(error) = fs::write(
        &candidate_snapshot_path,
        format!(
            "{}\n",
            serde_json::to_string_pretty(&candidate_json).unwrap_or_default()
        ),
    ) {
        fail(&runner, error.to_string());
        return;
    }

    log::info!(
        target: "catalog-dev-rust-diff",
        "starting db diff mode={mode} domains={} locales={} runtime={} candidate={} diff={}",
        domains.join(","),
        locales.join(","),
        runtime_db.display(),
        candidate_db.display(),
        diff_dir.display()
    );

    let report_status = CatalogDiffStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "report".to_string(),
        message: "Comparing runtime DB and candidate DB".to_string(),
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
    runner.set_status(report_status.clone());
    emit_status(&app, &report_status);
    let _ = write_diff_status_file(&diff_dir, &report_status);

    let mut changes = Vec::new();
    let mut domains_report = serde_json::Map::new();
    for domain in &domains {
        let before = domain_value(&runtime_json, domain);
        let after = domain_value(&candidate_json, domain);
        let changed = before != after;
        let before_count = domain_count(&before, domain);
        let after_count = domain_count(&after, domain);
        if changed {
            changes.push(serde_json::json!({
                "domain": domain,
                "kind": "db_changed",
                "severity": "info",
                "code": "candidate_differs",
                "message": format!("{domain}: runtime rows {before_count}, candidate rows {after_count}"),
                "details": {
                    "runtimeCount": before_count,
                    "candidateCount": after_count,
                },
            }));
        }
        domains_report.insert(
            domain.clone(),
            serde_json::json!({
                "changes": if changed { vec![serde_json::json!({
                    "domain": domain,
                    "kind": "db_changed",
                    "severity": "info",
                    "code": "candidate_differs",
                    "message": format!("{domain}: runtime rows {before_count}, candidate rows {after_count}"),
                })] } else { Vec::<serde_json::Value>::new() },
                "summary": {
                    "added": 0,
                    "removed": 0,
                    "changed": if changed { 1 } else { 0 },
                    "possibleRename": 0,
                    "errorCount": 0,
                    "warningCount": 0,
                    "infoCount": if changed { 1 } else { 0 },
                },
            }),
        );
    }
    let info_count = changes.len() as i64;
    let report = serde_json::json!({
        "schemaVersion": 1,
        "generatedAt": now_timestamp(),
        "importGate": "passed",
        "validationState": "not-applicable",
        "baselineSource": relative_path(&runtime_db),
        "runtimeDbPath": relative_path(&runtime_db),
        "candidateDbPath": relative_path(&candidate_db),
        "selectedDomains": domains.clone(),
        "selectedLocales": locales.clone(),
        "localeCount": locale_count,
        "totals": {
            "errorCount": 0,
            "warningCount": 0,
            "infoCount": info_count,
        },
        "blockingIssues": [],
        "changes": changes,
        "domains": domains_report,
        "summaryMarkdown": format!(
            "# Catalog DB diff\n\nRuntime: `{}`\nCandidate: `{}`\nInfo changes: {info_count}\n",
            relative_path(&runtime_db),
            relative_path(&candidate_db),
        ),
    });
    let report_text = match serde_json::to_string_pretty(&report) {
        Ok(text) => text,
        Err(error) => {
            fail(&runner, error.to_string());
            return;
        }
    };
    if let Err(error) = fs::write(diff_dir.join(DIFF_REPORT_FILE), format!("{report_text}\n")) {
        fail(&runner, error.to_string());
        return;
    }
    let final_status = CatalogDiffStatus {
        state: "completed".to_string(),
        mode: mode.to_string(),
        phase: "done".to_string(),
        message: "Catalog DB diff finished".to_string(),
        started_at: initial.started_at,
        updated_at: now_timestamp(),
        selected_domains: domains,
        selected_locales: locales,
        locale_count,
        import_gate: "passed".to_string(),
        error_count: 0,
        warning_count: 0,
        info_count,
    };
    runner.set_status(final_status.clone());
    emit_status(&app, &final_status);
    let _ = write_diff_status_file(&diff_dir, &final_status);
    log::info!(
        target: "catalog-dev-rust-diff",
        "db diff finished state={} import_gate={} errors={} warnings={} info={}",
        final_status.state,
        final_status.import_gate,
        final_status.error_count,
        final_status.warning_count,
        final_status.info_count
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
    let handle =
        thread::spawn(move || run_diff_job(app_for_thread, runner_for_thread, request_for_thread));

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

    let cleared = clear_pipeline_dir_pair(&poe2db_diff_dir_for(false), &poe2db_diff_dir_for(true))?;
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
