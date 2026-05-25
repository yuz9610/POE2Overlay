use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_json_reimport;
use crate::catalog_pipeline_util::{
    catalog_candidate_backup_path, catalog_candidate_db_path, clear_pipeline_dir_pair,
    ensure_pipeline_path, normalize_domains, normalize_locales, poe2db_diff_dir_for,
    poe2db_import_dir, poe2db_import_dir_for, poe2db_normalized_dir_for, resolve_repo_root,
    runtime_catalog_db_path,
};

const IMPORT_STATUS_FILE: &str = "import-status.json";
const IMPORT_REPORT_FILE: &str = "import-report.json";
const IMPORT_SCRIPT: &str = "scripts/poe2db/import_poe2db_catalog.mjs";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogImportStatus {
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
    pub warning_count: i64,
    #[serde(default)]
    pub error_count: i64,
    #[serde(default)]
    pub confirm_warnings: bool,
    #[serde(default)]
    pub force_import: bool,
    #[serde(default)]
    pub publish: bool,
}

impl Default for CatalogImportStatus {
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
            warning_count: 0,
            error_count: 0,
            confirm_warnings: false,
            force_import: false,
            publish: false,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartCatalogImportRequest {
    pub smoke: bool,
    #[serde(default)]
    pub confirm_warnings: bool,
    #[serde(default)]
    pub force: bool,
    #[serde(default)]
    pub publish: bool,
    #[serde(default)]
    pub domains: Option<Vec<String>>,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogImportReport {
    pub schema_version: i64,
    pub generated_at: String,
    pub mode: String,
    #[serde(default)]
    pub smoke: bool,
    #[serde(default)]
    pub confirm_warnings: bool,
    #[serde(default)]
    pub force_import: bool,
    #[serde(default)]
    pub publish: bool,
    #[serde(default)]
    pub db_only: bool,
    pub import_gate: String,
    pub validation_state: String,
    pub selected_domains: Vec<String>,
    pub selected_locales: Vec<String>,
    #[serde(default)]
    pub locale_count: i64,
    #[serde(default)]
    pub warning_count: i64,
    #[serde(default)]
    pub json_written: bool,
    #[serde(default)]
    pub db_reimport_pending: bool,
    #[serde(default)]
    pub db_reimport: Option<catalog_json_reimport::CatalogJsonReimportSummary>,
    #[serde(default)]
    pub publish_backup_path: String,
    #[serde(default)]
    pub publish_candidate_path: String,
    #[serde(default)]
    pub publish_runtime_path: String,
    #[serde(default)]
    pub domains: serde_json::Value,
}

pub struct CatalogImportRunner {
    status: Mutex<CatalogImportStatus>,
    thread: Mutex<Option<JoinHandle<()>>>,
}

impl CatalogImportRunner {
    pub fn new() -> Self {
        Self {
            status: Mutex::new(CatalogImportStatus::default()),
            thread: Mutex::new(None),
        }
    }

    fn set_status(&self, status: CatalogImportStatus) {
        if let Ok(mut guard) = self.status.lock() {
            *guard = status;
        }
    }

    fn current_status(&self) -> CatalogImportStatus {
        self.status
            .lock()
            .map(|guard| guard.clone())
            .unwrap_or_default()
    }

    pub fn is_running(&self) -> bool {
        self.import_thread_active()
    }

    fn import_thread_active(&self) -> bool {
        self.thread
            .lock()
            .ok()
            .and_then(|guard| guard.as_ref().map(|handle| !handle.is_finished()))
            .unwrap_or(false)
    }

    fn try_spawn_thread<F>(&self, job: F) -> Result<(), String>
    where
        F: FnOnce() + Send + 'static,
    {
        let mut guard = self
            .thread
            .lock()
            .map_err(|_| "catalog import runner lock poisoned".to_string())?;
        if guard.as_ref().is_some_and(|handle| !handle.is_finished()) {
            return Err("catalog import is already running".to_string());
        }
        *guard = Some(thread::spawn(job));
        Ok(())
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

fn resolve_import_paths(
    smoke: bool,
) -> Result<(PathBuf, PathBuf, PathBuf, PathBuf, PathBuf), String> {
    let repo_root = resolve_repo_root();
    let import_dir = ensure_pipeline_path(poe2db_import_dir_for(smoke));
    fs::create_dir_all(&import_dir).map_err(|error| error.to_string())?;

    let diff_dir = ensure_pipeline_path(poe2db_diff_dir_for(smoke));
    let normalized_dir = ensure_pipeline_path(poe2db_normalized_dir_for(smoke));
    let script_path = ensure_pipeline_path(repo_root.join(IMPORT_SCRIPT));
    if !script_path.is_file() {
        return Err(format!(
            "import script not found: {}",
            script_path.display()
        ));
    }

    Ok((repo_root, import_dir, diff_dir, normalized_dir, script_path))
}

fn read_json_file<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw)
        .map_err(|error| format!("invalid JSON at {}: {error}", path.display()))
}

fn write_import_status_file(dir: &Path, status: &CatalogImportStatus) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|error| error.to_string())?;
    let path = dir.join(IMPORT_STATUS_FILE);
    let payload = serde_json::to_string_pretty(status).map_err(|error| error.to_string())?;
    fs::write(path, format!("{payload}\n")).map_err(|error| error.to_string())
}

fn read_import_status_file(import_dir: &Path) -> Option<CatalogImportStatus> {
    let path = import_dir.join(IMPORT_STATUS_FILE);
    read_json_file(&path).ok()
}

fn now_timestamp() -> String {
    chrono::Utc::now().to_rfc3339()
}

fn emit_status(app: &AppHandle, status: &CatalogImportStatus) {
    let _ = app.emit("catalog-import-status-changed", status.clone());
}

fn poll_status_file(
    import_dir: &Path,
    runner: &CatalogImportRunner,
    app: &AppHandle,
    last_mtime: &mut Option<std::time::SystemTime>,
) {
    let path = import_dir.join(IMPORT_STATUS_FILE);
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
    if let Some(status) = read_import_status_file(import_dir) {
        runner.set_status(status.clone());
        emit_status(app, &status);
    }
}

fn patch_import_report(
    import_dir: &Path,
    db_reimport: catalog_json_reimport::CatalogJsonReimportSummary,
    catalog_db_path: Option<&Path>,
) -> Result<(), String> {
    let path = import_dir.join(IMPORT_REPORT_FILE);
    if !path.is_file() {
        return Ok(());
    }
    let mut report: serde_json::Value = read_json_file(&path)?;
    if let Some(obj) = report.as_object_mut() {
        obj.insert(
            "dbReimportPending".to_string(),
            serde_json::Value::Bool(false),
        );
        obj.insert(
            "dbReimport".to_string(),
            serde_json::to_value(db_reimport).map_err(|error| error.to_string())?,
        );
        if let Some(catalog_db_path) = catalog_db_path {
            let repo_root = resolve_repo_root();
            let relative = catalog_db_path
                .strip_prefix(&repo_root)
                .unwrap_or(catalog_db_path)
                .to_string_lossy()
                .replace('\\', "/");
            obj.insert(
                "catalogDbPath".to_string(),
                serde_json::Value::String(relative),
            );
        }
    }
    let text = serde_json::to_string_pretty(&report).map_err(|error| error.to_string())?;
    fs::write(path, format!("{text}\n")).map_err(|error| error.to_string())
}

fn is_pending_db_reimport_phase(phase: &str) -> bool {
    matches!(phase, "json-done" | "awaiting-db-reimport" | "db-reimport")
}

fn db_reimport_target(smoke: bool) -> (&'static str, Option<PathBuf>) {
    let _ = smoke;
    (
        "data/stage/catalog.db",
        Some(ensure_pipeline_path(catalog_candidate_db_path())),
    )
}

fn prepare_candidate_db(candidate_db_path: &Path) -> Result<(), String> {
    let runtime_db_path = ensure_pipeline_path(runtime_catalog_db_path());
    if let Some(parent) = candidate_db_path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    if runtime_db_path.is_file() {
        fs::copy(&runtime_db_path, candidate_db_path).map_err(|error| {
            format!(
                "copy runtime catalog.db to candidate failed: {} -> {}: {error}",
                runtime_db_path.display(),
                candidate_db_path.display()
            )
        })?;
        log::info!(
            target: "catalog-dev-rust-generate",
            "candidate initialized from runtime runtime={} candidate={}",
            runtime_db_path.display(),
            candidate_db_path.display()
        );
    } else if candidate_db_path.exists() {
        fs::remove_file(candidate_db_path).map_err(|error| error.to_string())?;
    }
    Ok(())
}

fn run_db_reimport_job(
    app: AppHandle,
    runner: Arc<CatalogImportRunner>,
    import_dir: PathBuf,
    smoke: bool,
    mut prior: CatalogImportStatus,
    domains: Vec<String>,
) {
    let (db_target_label, catalog_db_path) = db_reimport_target(smoke);
    if let Some(candidate_path) = catalog_db_path.as_deref() {
        if let Err(message) = prepare_candidate_db(candidate_path) {
            prior.state = "failed".to_string();
            prior.phase = "error".to_string();
            prior.message = message;
            prior.updated_at = now_timestamp();
            prior.error_count = 1;
            runner.set_status(prior.clone());
            emit_status(&app, &prior);
            let _ = write_import_status_file(&import_dir, &prior);
            return;
        }
    }
    prior.state = "running".to_string();
    prior.phase = "db-reimport".to_string();
    prior.message = format!(
        "Generating candidate {db_target_label} from staging JSON (may take 1–2 minutes for large catalogs)"
    );
    prior.updated_at = now_timestamp();
    prior.selected_domains = domains.clone();
    prior.error_count = 0;
    runner.set_status(prior.clone());
    emit_status(&app, &prior);
    let _ = write_import_status_file(&import_dir, &prior);

    log::info!(
        target: "catalog-dev-rust-generate",
        "starting candidate db generate target={db_target_label} domains={}",
        domains.join(",")
    );

    let staging_dir = import_dir.join("staging-json");
    match catalog_json_reimport::reimport_catalog_domains(
        &domains,
        Some(&staging_dir),
        catalog_db_path.as_deref(),
    ) {
        Ok(summary) => {
            let _ = patch_import_report(&import_dir, summary, catalog_db_path.as_deref());
            let mut final_status = read_import_status_file(&import_dir).unwrap_or(prior);
            final_status.state = "completed".to_string();
            final_status.phase = "done".to_string();
            final_status.message = format!("Candidate catalog.db generated → {db_target_label}");
            final_status.updated_at = now_timestamp();
            runner.set_status(final_status.clone());
            emit_status(&app, &final_status);
            let _ = write_import_status_file(&import_dir, &final_status);
            log::info!(
                target: "catalog-dev-rust-generate",
                "candidate generate finished state={} domains={}",
                final_status.state,
                domains.join(",")
            );
        }
        Err(message) => {
            log::error!(
                target: "catalog-dev-rust-import",
                "candidate db generate failed: {message}"
            );
            let mut failed = read_import_status_file(&import_dir).unwrap_or(prior);
            failed.state = "failed".to_string();
            failed.phase = "error".to_string();
            failed.message = message;
            failed.updated_at = now_timestamp();
            failed.error_count = 1;
            runner.set_status(failed.clone());
            emit_status(&app, &failed);
            let _ = write_import_status_file(&import_dir, &failed);
        }
    }
}

fn relative_repo_path(path: &Path) -> String {
    let repo_root = resolve_repo_root();
    path.strip_prefix(&repo_root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/")
}

fn write_publish_report(
    import_dir: &Path,
    status: &CatalogImportStatus,
    runtime_path: &Path,
    candidate_path: &Path,
    backup_path: &Path,
) -> Result<(), String> {
    let report = serde_json::json!({
        "schemaVersion": 1,
        "generatedAt": now_timestamp(),
        "mode": status.mode,
        "publish": true,
        "importGate": "published",
        "validationState": "not-applicable",
        "selectedDomains": status.selected_domains,
        "selectedLocales": status.selected_locales,
        "localeCount": status.locale_count,
        "warningCount": 0,
        "dbOnly": true,
        "legacyJsonUpdated": false,
        "jsonWritten": false,
        "dbReimportPending": false,
        "catalogDbPath": relative_repo_path(runtime_path),
        "publishRuntimePath": relative_repo_path(runtime_path),
        "publishCandidatePath": relative_repo_path(candidate_path),
        "publishBackupPath": relative_repo_path(backup_path),
        "domains": {},
    });
    let text = serde_json::to_string_pretty(&report).map_err(|error| error.to_string())?;
    fs::write(import_dir.join(IMPORT_REPORT_FILE), format!("{text}\n"))
        .map_err(|error| error.to_string())
}

fn run_publish_job(
    app: AppHandle,
    runner: Arc<CatalogImportRunner>,
    request: StartCatalogImportRequest,
) {
    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let locale_count = locales.len() as i64;
    let import_dir = ensure_pipeline_path(poe2db_import_dir_for(request.smoke));
    let candidate_path = ensure_pipeline_path(catalog_candidate_db_path());
    let runtime_path = ensure_pipeline_path(runtime_catalog_db_path());
    let backup_path = ensure_pipeline_path(catalog_candidate_backup_path());

    let mut status = CatalogImportStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "publish".to_string(),
        message: "Publishing candidate catalog.db".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains,
        selected_locales: locales,
        locale_count,
        import_gate: "publish".to_string(),
        warning_count: 0,
        error_count: 0,
        confirm_warnings: request.confirm_warnings,
        force_import: request.force,
        publish: true,
    };
    runner.set_status(status.clone());
    emit_status(&app, &status);
    let _ = write_import_status_file(&import_dir, &status);

    let fail = |runner: &CatalogImportRunner,
                app: &AppHandle,
                mut status: CatalogImportStatus,
                message: String| {
        status.state = "failed".to_string();
        status.phase = "error".to_string();
        status.message = message;
        status.updated_at = now_timestamp();
        status.error_count = 1;
        runner.set_status(status.clone());
        emit_status(app, &status);
        let _ = write_import_status_file(&import_dir, &status);
    };

    log::info!(
        target: "catalog-dev-rust-publish",
        "publish begin runtime={} candidate={} backup={}",
        runtime_path.display(),
        candidate_path.display(),
        backup_path.display()
    );

    if !candidate_path.is_file() {
        fail(
            &runner,
            &app,
            status,
            format!(
                "candidate catalog.db not found: {}",
                candidate_path.display()
            ),
        );
        return;
    }
    if let Some(parent) = backup_path.parent() {
        if let Err(error) = fs::create_dir_all(parent) {
            fail(&runner, &app, status, error.to_string());
            return;
        }
    }
    if backup_path.exists() {
        if let Err(error) = fs::remove_file(&backup_path) {
            fail(&runner, &app, status, error.to_string());
            return;
        }
    }
    if runtime_path.is_file() {
        if let Err(error) = fs::rename(&runtime_path, &backup_path) {
            fail(&runner, &app, status, error.to_string());
            return;
        }
        log::info!(
            target: "catalog-dev-rust-publish",
            "runtime moved to backup backup={}",
            backup_path.display()
        );
    }
    if let Err(error) = fs::copy(&candidate_path, &runtime_path) {
        fail(&runner, &app, status, error.to_string());
        return;
    }

    status.state = "completed".to_string();
    status.phase = "done".to_string();
    status.message = "Published candidate catalog.db to runtime".to_string();
    status.updated_at = now_timestamp();
    status.import_gate = "published".to_string();
    runner.set_status(status.clone());
    emit_status(&app, &status);
    let _ = write_import_status_file(&import_dir, &status);
    let _ = write_publish_report(
        &import_dir,
        &status,
        &runtime_path,
        &candidate_path,
        &backup_path,
    );
    log::info!(
        target: "catalog-dev-rust-publish",
        "publish complete runtime={} backup={}",
        runtime_path.display(),
        backup_path.display()
    );
}

fn maybe_resume_pending_db_reimport(app: &AppHandle, runner: &Arc<CatalogImportRunner>) {
    if runner.import_thread_active() {
        return;
    }

    let import_dir = poe2db_import_dir();
    let Some(status) = read_import_status_file(&import_dir) else {
        return;
    };
    if status.state != "running" || !is_pending_db_reimport_phase(&status.phase) {
        return;
    }

    let report_path = import_dir.join(IMPORT_REPORT_FILE);
    let report: CatalogImportReport = match read_json_file(&report_path) {
        Ok(report) => report,
        Err(error) => {
            log::warn!(
                target: "catalog-dev-rust-import",
                "orphan import status without report: {error}"
            );
            return;
        }
    };
    if !report.db_reimport_pending {
        return;
    }

    let staging_dir = import_dir.join("staging-json");
    if !staging_dir.is_dir() {
        log::warn!(
            target: "catalog-dev-rust-import",
            "orphan import status without staging-json"
        );
        return;
    }

    let domains = if status.selected_domains.is_empty() {
        report.selected_domains.clone()
    } else {
        status.selected_domains.clone()
    };
    if domains.is_empty() {
        return;
    }

    let smoke = report.smoke;
    let prior = status;
    let app_for_thread = app.clone();
    let runner_for_thread = Arc::clone(runner);
    if runner
        .try_spawn_thread(move || {
            run_db_reimport_job(
                app_for_thread,
                runner_for_thread,
                import_dir,
                smoke,
                prior,
                domains,
            );
        })
        .is_err()
    {
        return;
    }

    log::info!(
        target: "catalog-dev-rust-import",
        "resumed pending catalog.db reimport"
    );
}

fn run_import_job(
    app: AppHandle,
    runner: Arc<CatalogImportRunner>,
    request: StartCatalogImportRequest,
) {
    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let locale_count = locales.len() as i64;

    let fail = |runner: &CatalogImportRunner, message: String| {
        let status = CatalogImportStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "error".to_string(),
            message,
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            selected_domains: domains.clone(),
            selected_locales: locales.clone(),
            locale_count,
            import_gate: "blocked".to_string(),
            warning_count: 0,
            error_count: 1,
            confirm_warnings: request.confirm_warnings,
            force_import: request.force,
            publish: request.publish,
        };
        runner.set_status(status.clone());
        emit_status(&app, &status);
    };

    let (repo_root, import_dir, diff_dir, normalized_dir, script_path) =
        match resolve_import_paths(request.smoke) {
            Ok(paths) => paths,
            Err(message) => {
                fail(&runner, message);
                return;
            }
        };

    let initial = CatalogImportStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Launching catalog import".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        import_gate: String::new(),
        warning_count: 0,
        error_count: 0,
        confirm_warnings: request.confirm_warnings,
        force_import: request.force,
        publish: request.publish,
    };
    runner.set_status(initial.clone());
    emit_status(&app, &initial);

    let mut command = Command::new("node");
    command
        .current_dir(&repo_root)
        .arg(&script_path)
        .arg("--normalized-dir")
        .arg(&normalized_dir)
        .arg("--diff-dir")
        .arg(&diff_dir)
        .arg("--output-dir")
        .arg(&import_dir)
        .stderr(Stdio::piped());

    if request.smoke {
        command.arg("--smoke");
    }
    if request.confirm_warnings {
        command.arg("--confirm-warnings");
    }
    if request.force {
        command.arg("--force");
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
        target: "catalog-dev-rust-import",
        "starting import mode={mode} domains={} locales={} confirm_warnings={} force={}",
        domains.join(","),
        locales.join(","),
        request.confirm_warnings,
        request.force
    );

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            fail(&runner, error.to_string());
            return;
        }
    };

    let mut last_mtime = fs::metadata(import_dir.join(IMPORT_STATUS_FILE))
        .ok()
        .and_then(|metadata| metadata.modified().ok());

    use std::process::ExitStatus;
    let exit_status: ExitStatus = loop {
        poll_status_file(&import_dir, &runner, &app, &mut last_mtime);
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => thread::sleep(Duration::from_millis(400)),
            Err(error) => {
                fail(&runner, error.to_string());
                return;
            }
        }
    };

    poll_status_file(&import_dir, &runner, &app, &mut last_mtime);

    if !exit_status.success() {
        let mut final_status =
            read_import_status_file(&import_dir).unwrap_or_else(|| CatalogImportStatus {
                state: "failed".to_string(),
                mode: mode.to_string(),
                phase: "error".to_string(),
                message: "Catalog import script failed".to_string(),
                started_at: initial.started_at.clone(),
                updated_at: now_timestamp(),
                selected_domains: domains.clone(),
                selected_locales: locales.clone(),
                locale_count,
                import_gate: "blocked".to_string(),
                warning_count: 0,
                error_count: 1,
                confirm_warnings: request.confirm_warnings,
                force_import: request.force,
                publish: request.publish,
            });
        if final_status.state == "running" {
            final_status.state = "failed".to_string();
        }
        runner.set_status(final_status.clone());
        emit_status(&app, &final_status);
        return;
    }

    let db_target_label = "data/stage/catalog.db";

    let db_status = CatalogImportStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "db-reimport".to_string(),
        message: format!(
            "Generating candidate {db_target_label} from staging JSON (may take 1–2 minutes for large catalogs)"
        ),
        started_at: initial.started_at.clone(),
        updated_at: now_timestamp(),
        selected_domains: domains.clone(),
        selected_locales: locales.clone(),
        locale_count,
        import_gate: read_import_status_file(&import_dir)
            .map(|status| status.import_gate)
            .unwrap_or_else(|| "passed".to_string()),
        warning_count: read_import_status_file(&import_dir)
            .map(|status| status.warning_count)
            .unwrap_or(0),
        error_count: 0,
        confirm_warnings: request.confirm_warnings,
        force_import: request.force,
        publish: request.publish,
    };
    run_db_reimport_job(app, runner, import_dir, request.smoke, db_status, domains);
}

#[tauri::command]
pub fn get_catalog_import_status(
    app: AppHandle,
    runner: State<'_, Arc<CatalogImportRunner>>,
) -> Result<CatalogImportStatus, String> {
    runner.clear_finished_thread();
    maybe_resume_pending_db_reimport(&app, &runner);
    let import_dir = poe2db_import_dir();
    if runner.import_thread_active() {
        return Ok(runner.current_status());
    }

    if let Some(status) = read_import_status_file(&import_dir) {
        runner.set_status(status.clone());
        return Ok(status);
    }

    Ok(runner.current_status())
}

#[tauri::command]
pub fn get_catalog_import_report() -> Result<Option<CatalogImportReport>, String> {
    let path = poe2db_import_dir().join(IMPORT_REPORT_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    read_json_file(&path).map(Some)
}

#[tauri::command]
pub fn start_catalog_import(
    app: AppHandle,
    runner: State<'_, Arc<CatalogImportRunner>>,
    fetch_runner: State<'_, Arc<super::catalog_fetch_runner::CatalogFetchRunner>>,
    process_runner: State<'_, Arc<super::catalog_process_runner::CatalogProcessRunner>>,
    diff_runner: State<'_, Arc<super::catalog_diff_runner::CatalogDiffRunner>>,
    request: StartCatalogImportRequest,
) -> Result<CatalogImportStatus, String> {
    runner.clear_finished_thread();
    maybe_resume_pending_db_reimport(&app, &runner);
    if runner.import_thread_active() {
        return Err("catalog import is already running".to_string());
    }
    if fetch_runner.is_running() {
        return Err("catalog fetch is already running".to_string());
    }
    if process_runner.is_running() {
        return Err("catalog process is already running".to_string());
    }
    if diff_runner.is_running() {
        return Err("catalog diff is already running".to_string());
    }

    if runner
        .thread
        .lock()
        .map_err(|_| "catalog import runner lock poisoned".to_string())?
        .as_ref()
        .is_some_and(|handle| !handle.is_finished())
    {
        return Err("catalog import is already running".to_string());
    }

    let runner_for_thread = Arc::clone(&runner);
    let app_for_thread = app.clone();
    let request_for_thread = request.clone();
    runner.try_spawn_thread(move || {
        if request_for_thread.publish {
            run_publish_job(app_for_thread, runner_for_thread, request_for_thread)
        } else {
            run_import_job(app_for_thread, runner_for_thread, request_for_thread)
        }
    })?;

    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());
    let status = CatalogImportStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: "Queued catalog import".to_string(),
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        selected_domains: domains,
        selected_locales: locales.clone(),
        locale_count: locales.len() as i64,
        import_gate: String::new(),
        warning_count: 0,
        error_count: 0,
        confirm_warnings: request.confirm_warnings,
        force_import: request.force,
        publish: request.publish,
    };
    runner.set_status(status.clone());
    emit_status(&app, &status);
    Ok(status)
}

#[tauri::command]
pub fn clear_poe2db_import(
    app: AppHandle,
    runner: State<'_, Arc<CatalogImportRunner>>,
) -> Result<CatalogImportStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("cannot clear import while import is running".to_string());
    }

    let cleared =
        clear_pipeline_dir_pair(&poe2db_import_dir_for(false), &poe2db_import_dir_for(true))?;
    let import_dir = poe2db_import_dir();
    let idle = CatalogImportStatus {
        state: "idle".to_string(),
        message: if cleared > 0 {
            format!("Cleared {cleared} import entries")
        } else {
            "Import directory is already empty".to_string()
        },
        updated_at: now_timestamp(),
        ..CatalogImportStatus::default()
    };
    write_import_status_file(&import_dir, &idle)?;
    runner.set_status(idle.clone());
    emit_status(&app, &idle);
    log::info!(target: "catalog-dev-rust-import", "cleared import entries={cleared}");
    Ok(idle)
}
