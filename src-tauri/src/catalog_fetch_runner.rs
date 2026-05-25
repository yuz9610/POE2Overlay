use std::collections::BTreeMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_pipeline_util::{
    clear_pipeline_dir_pair, ensure_pipeline_path, join_ps_string_array, normalize_domains,
    normalize_locales, poe2db_staging_dir, poe2db_staging_dir_for, resolve_repo_root,
};

const FETCH_STATUS_FILE: &str = "fetch-status.json";
const FETCH_MANIFEST_FILE: &str = "fetch-manifest.json";
const FETCH_CANCEL_FLAG: &str = "fetch-cancel.flag";
const FETCH_RUN_FILE: &str = "fetch-run.json";
const FETCH_EVENTS_FILE: &str = "fetch-events.json";
const FETCH_SCRIPT: &str = "scripts/poe2db/fetch_poe2db_catalog.ps1";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchStatus {
    pub state: String,
    pub mode: String,
    pub phase: String,
    pub locale: String,
    pub message: String,
    pub started_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub selected_domains: Vec<String>,
    #[serde(default)]
    pub skipped_count: i64,
    #[serde(default)]
    pub discovered_total: i64,
    #[serde(default)]
    pub discovery_complete: bool,
    #[serde(default)]
    pub completed_count: i64,
    #[serde(default)]
    pub fetch_failure_count: i64,
    #[serde(default)]
    pub parse_failure_count: i64,
}

impl Default for CatalogFetchStatus {
    fn default() -> Self {
        Self {
            state: "idle".to_string(),
            mode: String::new(),
            phase: String::new(),
            locale: String::new(),
            message: String::new(),
            started_at: String::new(),
            updated_at: String::new(),
            selected_domains: Vec::new(),
            skipped_count: 0,
            discovered_total: 0,
            discovery_complete: false,
            completed_count: 0,
            fetch_failure_count: 0,
            parse_failure_count: 0,
        }
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartCatalogFetchRequest {
    pub smoke: bool,
    #[serde(default)]
    pub retry_failed: bool,
    #[serde(default)]
    pub domains: Option<Vec<String>>,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClearPoe2dbStagingRequest {
    #[serde(default)]
    pub domains: Option<Vec<String>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchRun {
    pub started_at: String,
    pub updated_at: String,
    pub mode: String,
    pub selected_domains: Vec<String>,
    pub locales: Vec<String>,
    pub discovered_total: i64,
    pub completed_count: i64,
    pub fetch_failure_count: i64,
    pub parse_failure_count: i64,
    pub last_state: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchEvent {
    pub kind: String,
    pub domain: String,
    pub locale: String,
    #[serde(default)]
    pub source_url: String,
    #[serde(default)]
    pub relative_path: String,
    #[serde(default)]
    pub discovered_from: String,
    #[serde(default)]
    pub message: String,
    pub at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchEventsFile {
    pub events: Vec<CatalogFetchEvent>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchManifestSummary {
    pub domain: String,
    pub locale: String,
    pub artifact_count: i64,
    pub row_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchManifestError {
    pub domain: String,
    pub locale: String,
    pub source_url: String,
    pub message: String,
    pub hard: bool,
    pub at: String,
    #[serde(default)]
    pub error_kind: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchManifest {
    pub fetched_at: String,
    pub started_at: String,
    pub mode: String,
    pub state: String,
    pub locales: Vec<String>,
    #[serde(default)]
    pub selected_domains: Vec<String>,
    #[serde(default)]
    pub skipped_count: i64,
    #[serde(default)]
    pub discovered_total: i64,
    #[serde(default)]
    pub discovery_complete: bool,
    #[serde(default)]
    pub completed_count: i64,
    #[serde(default)]
    pub fetch_failure_count: i64,
    #[serde(default)]
    pub parse_failure_count: i64,
    pub summaries: Vec<CatalogFetchManifestSummary>,
    pub errors: Vec<CatalogFetchManifestError>,
    pub error_count: i64,
    pub hard_failure_count: i64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogFetchStagingDomainSummary {
    pub domain: String,
    pub artifact_count: u64,
    pub summary_label: String,
    pub locale_count: u64,
    pub stats: Vec<CatalogDomainStat>,
    #[serde(default)]
    pub summaries: Vec<CatalogFetchManifestSummary>,
    pub sample_paths: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDomainStat {
    pub label: String,
    pub value: u64,
}

pub struct CatalogFetchRunner {
    status: Mutex<CatalogFetchStatus>,
    thread: Mutex<Option<JoinHandle<()>>>,
    child_pid: Mutex<Option<u32>>,
    stop_requested: AtomicBool,
}

impl CatalogFetchRunner {
    pub fn new() -> Self {
        Self {
            status: Mutex::new(CatalogFetchStatus::default()),
            thread: Mutex::new(None),
            child_pid: Mutex::new(None),
            stop_requested: AtomicBool::new(false),
        }
    }

    fn set_status(&self, status: CatalogFetchStatus) {
        if let Ok(mut guard) = self.status.lock() {
            *guard = status;
        }
    }

    fn current_status(&self) -> CatalogFetchStatus {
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

    fn reset_stop_flag(&self) {
        self.stop_requested.store(false, Ordering::SeqCst);
    }

    fn set_child_pid(&self, pid: u32) {
        if let Ok(mut guard) = self.child_pid.lock() {
            *guard = Some(pid);
        }
    }

    fn clear_child_pid(&self) {
        if let Ok(mut guard) = self.child_pid.lock() {
            *guard = None;
        }
    }

    fn kill_active_child(&self) {
        let pid = self
            .child_pid
            .lock()
            .ok()
            .and_then(|mut guard| guard.take());
        if let Some(pid) = pid {
            let _ = kill_fetch_process_tree(pid);
        }
    }
}

fn kill_fetch_process_tree(pid: u32) -> Result<(), String> {
    #[cfg(windows)]
    {
        let status = Command::new("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|error| error.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err(format!("taskkill failed for pid {pid}"))
        }
    }
    #[cfg(not(windows))]
    {
        let status = Command::new("kill")
            .args(["-TERM", &pid.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|error| error.to_string())?;
        if status.success() {
            Ok(())
        } else {
            Err(format!("kill failed for pid {pid}"))
        }
    }
}

fn write_cancel_flag(staging_dir: &Path) -> Result<(), String> {
    fs::write(staging_dir.join(FETCH_CANCEL_FLAG), "1").map_err(|error| error.to_string())
}

fn remove_cancel_flag(staging_dir: &Path) {
    let _ = fs::remove_file(staging_dir.join(FETCH_CANCEL_FLAG));
}

fn resolve_fetch_paths(smoke: bool) -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let repo_root = resolve_repo_root();
    let staging_dir = ensure_pipeline_path(poe2db_staging_dir_for(smoke));
    fs::create_dir_all(&staging_dir).map_err(|error| error.to_string())?;

    let script_path = ensure_pipeline_path(repo_root.join(FETCH_SCRIPT));
    if !script_path.is_file() {
        return Err(format!("fetch script not found: {}", script_path.display()));
    }

    Ok((repo_root, staging_dir, script_path))
}

fn read_json_file<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw)
        .map_err(|error| format!("invalid JSON at {}: {error}", path.display()))
}

fn read_status_file(staging_dir: &Path) -> Option<CatalogFetchStatus> {
    let path = staging_dir.join(FETCH_STATUS_FILE);
    read_json_file(&path).ok()
}

fn emit_status(app: &AppHandle, status: &CatalogFetchStatus) {
    let _ = app.emit("catalog-fetch-status-changed", status.clone());
}

fn resolve_pwsh() -> Result<String, String> {
    if Command::new("pwsh")
        .arg("-NoLogo")
        .arg("-Command")
        .arg("$PSVersionTable.PSVersion.Major")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
    {
        return Ok("pwsh".to_string());
    }

    Err(
        "PowerShell 7+ (pwsh) not found on PATH. Install pwsh before running catalog fetch."
            .to_string(),
    )
}

fn now_timestamp() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

fn write_status_file(staging_dir: &Path, status: &CatalogFetchStatus) -> Result<(), String> {
    let path = staging_dir.join(FETCH_STATUS_FILE);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }
    let raw = serde_json::to_string_pretty(status).map_err(|error| error.to_string())?;
    fs::write(&path, format!("{raw}\n")).map_err(|error| error.to_string())
}

fn poll_status_file(
    staging_dir: &Path,
    runner: &CatalogFetchRunner,
    app: &AppHandle,
    last_mtime: &mut Option<std::time::SystemTime>,
) {
    let path = staging_dir.join(FETCH_STATUS_FILE);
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
    if let Some(status) = read_status_file(staging_dir) {
        runner.set_status(status.clone());
        emit_status(app, &status);
    }
}

fn is_rust_placeholder_status(status: &CatalogFetchStatus) -> bool {
    status.state == "running"
        && status.phase == "init"
        && status.message.starts_with("Launching fetch orchestration")
}

fn cancelled_fetch_status(mode: &str, initial: &CatalogFetchStatus) -> CatalogFetchStatus {
    CatalogFetchStatus {
        state: "cancelled".to_string(),
        mode: mode.to_string(),
        phase: "done".to_string(),
        message: "Fetch stopped by user".to_string(),
        started_at: initial.started_at.clone(),
        updated_at: now_timestamp(),
        locale: initial.locale.clone(),
        selected_domains: initial.selected_domains.clone(),
        skipped_count: initial.skipped_count,
        discovered_total: initial.discovered_total,
        discovery_complete: initial.discovery_complete,
        completed_count: initial.completed_count,
        fetch_failure_count: initial.fetch_failure_count,
        parse_failure_count: initial.parse_failure_count,
    }
}

fn run_fetch_job(
    app: AppHandle,
    runner: Arc<CatalogFetchRunner>,
    request: StartCatalogFetchRequest,
) {
    runner.reset_stop_flag();
    remove_cancel_flag(&poe2db_staging_dir());

    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());

    let (repo_root, staging_dir, script_path) = match resolve_fetch_paths(request.smoke) {
        Ok(paths) => paths,
        Err(message) => {
            let status = CatalogFetchStatus {
                state: "failed".to_string(),
                mode: mode.to_string(),
                phase: "init".to_string(),
                message,
                started_at: now_timestamp(),
                updated_at: now_timestamp(),
                locale: String::new(),
                selected_domains: domains.clone(),
                skipped_count: 0,
                discovered_total: 0,
                discovery_complete: false,
                completed_count: 0,
                fetch_failure_count: 0,
                parse_failure_count: 0,
            };
            runner.set_status(status.clone());
            emit_status(&app, &status);
            return;
        }
    };

    let fail = |message: String| {
        runner.clear_child_pid();
        let status = CatalogFetchStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "init".to_string(),
            message,
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            locale: String::new(),
            selected_domains: domains.clone(),
            skipped_count: 0,
            discovered_total: 0,
            discovery_complete: false,
            completed_count: 0,
            fetch_failure_count: 0,
            parse_failure_count: 0,
        };
        runner.set_status(status.clone());
        emit_status(&app, &status);
    };

    let pwsh = match resolve_pwsh() {
        Ok(path) => path,
        Err(message) => {
            fail(message);
            return;
        }
    };

    let mut command = Command::new(&pwsh);
    command
        .current_dir(&repo_root)
        .arg("-NoLogo")
        .arg("-NoProfile")
        .arg("-ExecutionPolicy")
        .arg("Bypass")
        .arg("-File")
        .arg(&script_path)
        .arg("-StagingDir")
        .arg(&staging_dir)
        .stderr(Stdio::piped());

    if request.smoke {
        command.arg("-SmokeTest");
    } else {
        command.arg("-Full");
    }

    if request.retry_failed {
        command.arg("-RetryFailed");
    }

    if !request.smoke {
        command.arg("-Domains");
        command.arg(join_ps_string_array(&domains));
    }

    command.arg("-Locales");
    command.arg(join_ps_string_array(&locales));

    log::info!(
        target: "catalog-dev-rust-fetch",
        "starting fetch mode={mode} retry_failed={} domains={} locales={} repo={} staging={} script={}",
        request.retry_failed,
        domains.join(","),
        locales.join(","),
        repo_root.display(),
        staging_dir.display(),
        script_path.display()
    );

    let initial = CatalogFetchStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: if request.retry_failed {
            "Launching fetch orchestration (retry failed)".to_string()
        } else {
            "Launching fetch orchestration".to_string()
        },
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        locale: String::new(),
        selected_domains: domains.clone(),
        skipped_count: 0,
        discovered_total: 0,
        discovery_complete: false,
        completed_count: 0,
        fetch_failure_count: 0,
        parse_failure_count: 0,
    };
    runner.set_status(initial.clone());
    emit_status(&app, &initial);
    if let Err(error) = write_status_file(&staging_dir, &initial) {
        fail(error);
        return;
    }

    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(error) => {
            fail(error.to_string());
            return;
        }
    };

    runner.set_child_pid(child.id());

    let mut last_mtime = fs::metadata(staging_dir.join(FETCH_STATUS_FILE))
        .ok()
        .and_then(|metadata| metadata.modified().ok());
    use std::process::ExitStatus;

    let exit_status: ExitStatus = 'wait: loop {
        poll_status_file(&staging_dir, &runner, &app, &mut last_mtime);
        if runner.stop_requested.load(Ordering::SeqCst) {
            runner.kill_active_child();
            loop {
                match child.try_wait() {
                    Ok(Some(status)) => break 'wait status,
                    Ok(None) => thread::sleep(Duration::from_millis(100)),
                    Err(error) => {
                        runner.clear_child_pid();
                        fail(error.to_string());
                        return;
                    }
                }
            }
        }
        match child.try_wait() {
            Ok(Some(status)) => break 'wait status,
            Ok(None) => thread::sleep(Duration::from_millis(400)),
            Err(error) => {
                runner.clear_child_pid();
                fail(error.to_string());
                return;
            }
        }
    };

    runner.clear_child_pid();
    remove_cancel_flag(&staging_dir);
    poll_status_file(&staging_dir, &runner, &app, &mut last_mtime);

    if runner.stop_requested.load(Ordering::SeqCst) {
        let final_status = read_status_file(&staging_dir)
            .filter(|status| status.state == "cancelled")
            .unwrap_or_else(|| cancelled_fetch_status(mode, &initial));
        let _ = write_status_file(&staging_dir, &final_status);
        runner.set_status(final_status.clone());
        emit_status(&app, &final_status);
        log::info!(
            target: "catalog-dev-rust-fetch",
            "fetch cancelled message={}",
            final_status.message
        );
        return;
    }

    let mut stderr_text = String::new();
    if let Some(mut stderr) = child.stderr.take() {
        let _ = stderr.read_to_string(&mut stderr_text);
    }
    if !stderr_text.trim().is_empty() {
        log::warn!(
            target: "catalog-dev-rust-fetch",
            "pwsh stderr: {}",
            stderr_text.trim()
        );
    }
    log::info!(
        target: "catalog-dev-rust-fetch",
        "pwsh exit code={:?}",
        exit_status.code()
    );

    let mut final_status = read_status_file(&staging_dir).unwrap_or_else(|| CatalogFetchStatus {
        state: "completed".to_string(),
        mode: mode.to_string(),
        phase: "done".to_string(),
        message: "Fetch process finished".to_string(),
        started_at: initial.started_at.clone(),
        updated_at: now_timestamp(),
        locale: String::new(),
        selected_domains: initial.selected_domains.clone(),
        skipped_count: initial.skipped_count,
        discovered_total: 0,
        discovery_complete: false,
        completed_count: 0,
        fetch_failure_count: 0,
        parse_failure_count: 0,
    });

    if final_status.state == "cancelled" {
        runner.set_status(final_status.clone());
        emit_status(&app, &final_status);
        return;
    }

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
        final_status.message =
            format!("Fetch script exited before updating status (exit={exit_code}).{detail}");
        final_status.updated_at = now_timestamp();
        let _ = write_status_file(&staging_dir, &final_status);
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
        target: "catalog-dev-rust-fetch",
        "fetch finished state={} message={}",
        final_status.state,
        final_status.message
    );
}

fn fetch_summary_domain(relative_path: &str) -> Option<&'static str> {
    if relative_path.starts_with("areas/pages/") {
        return Some("areas-pages");
    }
    if relative_path.starts_with("areas/sections/") {
        return Some("areas-sections");
    }
    if relative_path.starts_with("areas/section-index.") {
        return Some("areas-section-index");
    }
    if relative_path.starts_with("skills/pages/") {
        return Some("skills-pages");
    }
    if relative_path.starts_with("skills/index/") || relative_path.starts_with("skills/indexes/") {
        return Some("skills-index");
    }
    if relative_path.starts_with("item-bases/categories/") {
        return Some("item-bases");
    }
    if relative_path.starts_with("modifiers/categories/") {
        return Some("modifiers");
    }
    None
}

fn locale_from_fetch_artifact(relative_path: &str) -> Option<String> {
    let name = Path::new(relative_path).file_name()?.to_str()?;
    let stem = name.strip_suffix(".json")?;
    let (_, locale) = stem.rsplit_once('.')?;
    Some(locale.to_string())
}

fn collect_json_files(
    staging_dir: &Path,
    path: PathBuf,
    count: &mut u64,
    samples: &mut Vec<String>,
    summaries: &mut BTreeMap<(String, String), u64>,
) {
    if path.is_dir() {
        if let Ok(entries) = fs::read_dir(path) {
            for entry in entries.flatten() {
                collect_json_files(staging_dir, entry.path(), count, samples, summaries);
            }
        }
        return;
    }

    if path.extension().and_then(|value| value.to_str()) != Some("json") {
        return;
    }

    if path
        .file_name()
        .and_then(|value| value.to_str())
        .is_some_and(|name| {
            name == FETCH_STATUS_FILE
                || name == FETCH_MANIFEST_FILE
                || name == FETCH_RUN_FILE
                || name == FETCH_EVENTS_FILE
        })
    {
        return;
    }

    *count += 1;
    if let Ok(relative_path) = path.strip_prefix(staging_dir) {
        let relative = relative_path.display().to_string().replace('\\', "/");
        if let (Some(domain), Some(locale)) = (
            fetch_summary_domain(&relative),
            locale_from_fetch_artifact(&relative),
        ) {
            *summaries.entry((domain.to_string(), locale)).or_insert(0) += 1;
        }
        if samples.len() < 5 {
            samples.push(relative);
        }
    } else if samples.len() < 5 {
        samples.push(path.display().to_string());
    }
}

fn staging_manifest(staging_dir: &Path) -> Option<CatalogFetchManifest> {
    let path = staging_dir.join(FETCH_MANIFEST_FILE);
    if !path.is_file() {
        return None;
    }
    read_json_file(&path).ok()
}

fn build_staging_summary_label(
    domain: &str,
    artifact_count: u64,
    manifest: Option<&CatalogFetchManifest>,
) -> (String, u64, Vec<CatalogDomainStat>) {
    let locale_count = manifest
        .map(|entry| entry.locales.len() as u64)
        .unwrap_or(0);

    if domain == "areas" {
        if let Some(entry) = manifest {
            let section_count = entry
                .summaries
                .iter()
                .filter(|row| row.domain == "areas-section-index")
                .map(|row| row.row_count)
                .max()
                .unwrap_or(0)
                .max(0) as u64;
            let map_count = entry
                .summaries
                .iter()
                .filter(|row| row.domain == "areas-pages")
                .map(|row| row.row_count)
                .max()
                .unwrap_or(0)
                .max(0) as u64;
            let locales = locale_count.max(1);
            let stats = vec![
                CatalogDomainStat {
                    label: "sections".to_string(),
                    value: section_count,
                },
                CatalogDomainStat {
                    label: "maps/locale".to_string(),
                    value: map_count,
                },
                CatalogDomainStat {
                    label: "artifacts".to_string(),
                    value: artifact_count,
                },
            ];
            let summary_label = format!(
                "{artifact_count} artifacts · {section_count} sections · {map_count} maps/語系 · {locales} 語系"
            );
            return (summary_label, locales, stats);
        }
    }

    let locales = locale_count.max(if artifact_count > 0 { 1 } else { 0 });
    let summary_label = if locales > 0 {
        format!("{artifact_count} artifacts · {locales} 語系")
    } else {
        format!("{artifact_count} artifacts")
    };
    (
        summary_label,
        locales,
        vec![CatalogDomainStat {
            label: "artifacts".to_string(),
            value: artifact_count,
        }],
    )
}

fn collect_domain_summary(staging_dir: &Path, domain: &str) -> CatalogFetchStagingDomainSummary {
    let domain_dir = staging_dir.join(domain);
    let manifest = staging_manifest(staging_dir);
    let mut sample_paths = Vec::new();
    let mut artifact_count = 0u64;
    let mut summary_counts: BTreeMap<(String, String), u64> = BTreeMap::new();

    if domain_dir.is_dir() {
        if let Ok(entries) = fs::read_dir(&domain_dir) {
            for entry in entries.flatten() {
                collect_json_files(
                    staging_dir,
                    entry.path(),
                    &mut artifact_count,
                    &mut sample_paths,
                    &mut summary_counts,
                );
            }
        }
    }

    sample_paths.sort();
    sample_paths.truncate(5);

    let (summary_label, locale_count, stats) =
        build_staging_summary_label(domain, artifact_count, manifest.as_ref());

    CatalogFetchStagingDomainSummary {
        domain: domain.to_string(),
        artifact_count,
        summary_label,
        locale_count,
        stats,
        summaries: summary_counts
            .into_iter()
            .map(|((domain, locale), count)| CatalogFetchManifestSummary {
                domain,
                locale,
                artifact_count: count as i64,
                row_count: count as i64,
            })
            .collect(),
        sample_paths,
    }
}

fn remove_path_if_exists(path: &Path) -> Result<u64, String> {
    if !path.exists() {
        return Ok(0);
    }
    if path.is_dir() {
        fs::remove_dir_all(path).map_err(|error| error.to_string())?;
    } else {
        fs::remove_file(path).map_err(|error| error.to_string())?;
    }
    Ok(1)
}

fn clear_fetch_metadata(staging_dir: &Path) -> Result<u64, String> {
    fs::create_dir_all(staging_dir).map_err(|error| error.to_string())?;
    let mut cleared = 0;
    for file_name in [
        FETCH_STATUS_FILE,
        FETCH_MANIFEST_FILE,
        FETCH_RUN_FILE,
        FETCH_EVENTS_FILE,
        FETCH_CANCEL_FLAG,
    ] {
        cleared += remove_path_if_exists(&staging_dir.join(file_name))?;
    }
    Ok(cleared)
}

fn clear_staging_domains(staging_dir: &Path, domains: &[String]) -> Result<u64, String> {
    fs::create_dir_all(staging_dir).map_err(|error| error.to_string())?;
    let mut cleared = 0;
    for domain in domains {
        cleared += remove_path_if_exists(&staging_dir.join(domain))?;
    }
    cleared += clear_fetch_metadata(staging_dir)?;
    Ok(cleared)
}

#[tauri::command]
pub fn get_catalog_fetch_status(
    runner: State<'_, Arc<CatalogFetchRunner>>,
) -> Result<CatalogFetchStatus, String> {
    runner.clear_finished_thread();
    let staging_dir = poe2db_staging_dir();
    if runner.is_running() {
        return Ok(runner.current_status());
    }

    if let Some(status) = read_status_file(&staging_dir) {
        runner.set_status(status.clone());
        return Ok(status);
    }

    Ok(runner.current_status())
}

#[tauri::command]
pub fn get_catalog_fetch_manifest() -> Result<Option<CatalogFetchManifest>, String> {
    let path = poe2db_staging_dir().join(FETCH_MANIFEST_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    read_json_file(&path).map(Some)
}

#[tauri::command]
pub fn list_poe2db_staging_domains() -> Result<Vec<CatalogFetchStagingDomainSummary>, String> {
    let staging_dir = poe2db_staging_dir();
    if !staging_dir.is_dir() {
        return Ok(Vec::new());
    }

    Ok(vec![
        collect_domain_summary(&staging_dir, "areas"),
        collect_domain_summary(&staging_dir, "skills"),
        collect_domain_summary(&staging_dir, "item-bases"),
        collect_domain_summary(&staging_dir, "modifiers"),
    ])
}

#[tauri::command]
pub fn stop_catalog_fetch(
    app: AppHandle,
    runner: State<'_, Arc<CatalogFetchRunner>>,
) -> Result<CatalogFetchStatus, String> {
    runner.clear_finished_thread();
    if !runner.is_running() {
        return Err("catalog fetch is not running".to_string());
    }

    runner.stop_requested.store(true, Ordering::SeqCst);

    let status_snapshot = runner.current_status();
    let staging_dir = poe2db_staging_dir_for(status_snapshot.mode == "smoke");
    let _ = write_cancel_flag(&staging_dir);

    let mut status = read_status_file(&staging_dir).unwrap_or(status_snapshot);
    status.state = "cancelled".to_string();
    status.phase = "done".to_string();
    status.message = "Stopping fetch…".to_string();
    status.updated_at = now_timestamp();
    write_status_file(&staging_dir, &status)?;
    runner.set_status(status.clone());
    emit_status(&app, &status);

    runner.kill_active_child();

    Ok(status)
}

#[tauri::command]
pub fn get_catalog_fetch_run() -> Result<Option<CatalogFetchRun>, String> {
    let path = poe2db_staging_dir().join(FETCH_RUN_FILE);
    if !path.is_file() {
        return Ok(None);
    }
    read_json_file(&path).map(Some)
}

#[tauri::command]
pub fn get_catalog_fetch_events() -> Result<CatalogFetchEventsFile, String> {
    let path = poe2db_staging_dir().join(FETCH_EVENTS_FILE);
    if !path.is_file() {
        return Ok(CatalogFetchEventsFile { events: Vec::new() });
    }
    read_json_file(&path)
}

#[tauri::command]
pub fn clear_poe2db_staging(
    app: AppHandle,
    runner: State<'_, Arc<CatalogFetchRunner>>,
    request: Option<ClearPoe2dbStagingRequest>,
) -> Result<CatalogFetchStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("cannot clear staging while fetch is running".to_string());
    }

    let domains = request
        .as_ref()
        .and_then(|request| request.domains.as_deref());
    let domain_list = normalize_domains(domains);
    let clear_all = domains.is_none();
    let cleared = if clear_all {
        clear_pipeline_dir_pair(
            &poe2db_staging_dir_for(false),
            &poe2db_staging_dir_for(true),
        )?
    } else {
        clear_staging_domains(&poe2db_staging_dir_for(false), &domain_list)?
            + clear_staging_domains(&poe2db_staging_dir_for(true), &domain_list)?
    };
    let scope = if clear_all {
        "staging".to_string()
    } else {
        format!("staging domains {}", domain_list.join(", "))
    };
    let idle = CatalogFetchStatus {
        state: "idle".to_string(),
        message: if cleared > 0 {
            format!("Cleared {cleared} {scope} entries")
        } else {
            format!("{scope} already empty")
        },
        updated_at: now_timestamp(),
        ..CatalogFetchStatus::default()
    };
    runner.set_status(idle.clone());
    emit_status(&app, &idle);
    log::info!(
        target: "catalog-dev-rust-fetch",
        "cleared staging scope={} entries={cleared}",
        scope
    );
    Ok(idle)
}

#[tauri::command]
pub fn start_catalog_fetch(
    app: AppHandle,
    runner: State<'_, Arc<CatalogFetchRunner>>,
    process_runner: State<'_, Arc<super::catalog_process_runner::CatalogProcessRunner>>,
    diff_runner: State<'_, Arc<super::catalog_diff_runner::CatalogDiffRunner>>,
    import_runner: State<'_, Arc<super::catalog_import_runner::CatalogImportRunner>>,
    request: StartCatalogFetchRequest,
) -> Result<CatalogFetchStatus, String> {
    runner.clear_finished_thread();
    if runner.is_running() {
        return Err("catalog fetch is already running".to_string());
    }
    if process_runner.is_running() {
        return Err("catalog process is already running".to_string());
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
        .map_err(|_| "catalog fetch runner lock poisoned".to_string())?
        .is_some()
    {
        return Err("catalog fetch is already running".to_string());
    }

    let runner_for_thread = Arc::clone(&runner);
    let app_for_thread = app.clone();
    let request_for_thread = request.clone();
    let handle =
        thread::spawn(move || run_fetch_job(app_for_thread, runner_for_thread, request_for_thread));

    *runner
        .thread
        .lock()
        .map_err(|_| "catalog fetch runner lock poisoned".to_string())? = Some(handle);

    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let status = CatalogFetchStatus {
        state: "running".to_string(),
        mode: mode.to_string(),
        phase: "init".to_string(),
        message: if request.retry_failed {
            "Queued catalog fetch (retry failed)".to_string()
        } else {
            "Queued catalog fetch".to_string()
        },
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        locale: String::new(),
        selected_domains: domains,
        skipped_count: 0,
        discovered_total: 0,
        discovery_complete: false,
        completed_count: 0,
        fetch_failure_count: 0,
        parse_failure_count: 0,
    };
    runner.set_status(status.clone());
    emit_status(&app, &status);
    Ok(status)
}
