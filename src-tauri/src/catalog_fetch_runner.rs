use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, State};

use crate::catalog_pipeline_util::{normalize_domains, normalize_locales};
use crate::paths;

const FETCH_STATUS_FILE: &str = "fetch-status.json";
const FETCH_MANIFEST_FILE: &str = "fetch-manifest.json";
const FETCH_SCRIPT: &str = "scripts/fetch_poe2db_catalog.ps1";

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
    pub resume: bool,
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
            resume: false,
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
    pub resume: bool,
    pub domains: Option<Vec<String>>,
    #[serde(default)]
    pub locales: Option<Vec<String>>,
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
    pub resume: bool,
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
}

impl CatalogFetchRunner {
    pub fn new() -> Self {
        Self {
            status: Mutex::new(CatalogFetchStatus::default()),
            thread: Mutex::new(None),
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
        if guard
            .as_ref()
            .is_some_and(|handle| handle.is_finished())
        {
            *guard = None;
        }
    }
}

fn normalize_path(path: PathBuf) -> PathBuf {
    #[cfg(windows)]
    {
        let text = path.display().to_string();
        if let Some(stripped) = text.strip_prefix(r"\\?\") {
            return PathBuf::from(stripped);
        }
    }
    path
}

fn canonicalize_existing(path: PathBuf) -> PathBuf {
    normalize_path(fs::canonicalize(&path).unwrap_or(path))
}

fn resolve_fetch_paths() -> Result<(PathBuf, PathBuf, PathBuf), String> {
    let data_dir = paths::data_dir();
    fs::create_dir_all(&data_dir).map_err(|error| error.to_string())?;
    let data_dir = canonicalize_existing(data_dir);

    let repo_root = data_dir
        .parent()
        .ok_or_else(|| "failed to resolve repo root from data directory".to_string())?
        .to_path_buf();
    let repo_root = canonicalize_existing(repo_root);

    let staging_dir = data_dir.join("poe2db-staging");
    fs::create_dir_all(&staging_dir).map_err(|error| error.to_string())?;
    let staging_dir = canonicalize_existing(staging_dir);

    let script_path = repo_root.join(FETCH_SCRIPT);
    if !script_path.is_file() {
        return Err(format!(
            "fetch script not found: {}",
            script_path.display()
        ));
    }
    let script_path = canonicalize_existing(script_path);

    Ok((repo_root, staging_dir, script_path))
}

pub fn poe2db_staging_dir() -> PathBuf {
    let dir = paths::data_dir().join("poe2db-staging");
    if dir.is_dir() {
        canonicalize_existing(dir)
    } else {
        dir
    }
}

fn read_json_file<T: for<'de> Deserialize<'de>>(path: &Path) -> Result<T, String> {
    let raw = fs::read_to_string(path).map_err(|error| error.to_string())?;
    serde_json::from_str(&raw).map_err(|error| format!("invalid JSON at {}: {error}", path.display()))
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

    Err("PowerShell 7+ (pwsh) not found on PATH. Install pwsh before running catalog fetch.".to_string())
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

fn run_fetch_job(app: AppHandle, runner: Arc<CatalogFetchRunner>, request: StartCatalogFetchRequest) {
    let mode = if request.smoke { "smoke" } else { "full" };
    let domains = normalize_domains(request.domains.as_deref());
    let locales = normalize_locales(request.locales.as_deref());

    let (repo_root, staging_dir, script_path) = match resolve_fetch_paths() {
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
                resume: request.resume,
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
        let status = CatalogFetchStatus {
            state: "failed".to_string(),
            mode: mode.to_string(),
            phase: "init".to_string(),
            message,
            started_at: now_timestamp(),
            updated_at: now_timestamp(),
            locale: String::new(),
            resume: request.resume,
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

    if request.resume {
        command.arg("-Resume");
    }

    if !request.smoke {
        command.arg("-Domains");
        for domain in &domains {
            command.arg(domain);
        }
    }

    command.arg("-Locales");
    for locale in &locales {
        command.arg(locale);
    }

    log::info!(
        target: "catalog-dev-rust-fetch",
        "starting fetch mode={mode} resume={} domains={} locales={} repo={} staging={} script={}",
        request.resume,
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
        message: if request.resume {
            "Launching fetch orchestration (resume)".to_string()
        } else {
            "Launching fetch orchestration".to_string()
        },
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        locale: String::new(),
        resume: request.resume,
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

    let mut last_mtime = fs::metadata(staging_dir.join(FETCH_STATUS_FILE))
        .ok()
        .and_then(|metadata| metadata.modified().ok());
    use std::process::ExitStatus;

    let exit_status: ExitStatus = loop {
        poll_status_file(&staging_dir, &runner, &app, &mut last_mtime);
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => thread::sleep(Duration::from_millis(400)),
            Err(error) => {
                fail(error.to_string());
                return;
            }
        }
    };

    poll_status_file(&staging_dir, &runner, &app, &mut last_mtime);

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
        resume: initial.resume,
        selected_domains: initial.selected_domains.clone(),
        skipped_count: initial.skipped_count,
            discovered_total: 0,
            discovery_complete: false,
            completed_count: 0,
            fetch_failure_count: 0,
            parse_failure_count: 0,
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
            "Fetch script exited before updating status (exit={exit_code}).{detail}"
        );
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

fn collect_json_files(path: PathBuf, count: &mut u64, samples: &mut Vec<String>) {
    if path.is_dir() {
        if let Ok(entries) = fs::read_dir(path) {
            for entry in entries.flatten() {
                collect_json_files(entry.path(), count, samples);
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
        .is_some_and(|name| name == FETCH_STATUS_FILE || name == FETCH_MANIFEST_FILE)
    {
        return;
    }

    *count += 1;
    if samples.len() < 5 {
        if let Ok(relative) = path.strip_prefix(poe2db_staging_dir()) {
            samples.push(relative.display().to_string());
        } else {
            samples.push(path.display().to_string());
        }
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

    if domain_dir.is_dir() {
        if let Ok(entries) = fs::read_dir(&domain_dir) {
            for entry in entries.flatten() {
                collect_json_files(entry.path(), &mut artifact_count, &mut sample_paths);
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
        sample_paths,
    }
}

#[tauri::command]
pub fn get_catalog_fetch_status(runner: State<'_, Arc<CatalogFetchRunner>>) -> Result<CatalogFetchStatus, String> {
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
pub fn start_catalog_fetch(
    app: AppHandle,
    runner: State<'_, Arc<CatalogFetchRunner>>,
    process_runner: State<'_, Arc<super::catalog_process_runner::CatalogProcessRunner>>,
    diff_runner: State<'_, Arc<super::catalog_diff_runner::CatalogDiffRunner>>,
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
    let handle = thread::spawn(move || run_fetch_job(app_for_thread, runner_for_thread, request_for_thread));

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
        message: if request.resume {
            "Queued catalog fetch (resume)".to_string()
        } else {
            "Queued catalog fetch".to_string()
        },
        started_at: now_timestamp(),
        updated_at: now_timestamp(),
        locale: String::new(),
        resume: request.resume,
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
