use std::path::Path;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

use crate::build_data::list_build_files;
use crate::paths;

const DEBOUNCE_MS: u64 = 300;

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct BuildChangedPayload {
    build_file: String,
}

pub struct BuildWatcher {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
    active_build_file: Arc<Mutex<String>>,
    log_target: &'static str,
}

impl BuildWatcher {
    pub fn start(app: AppHandle, build_file: String) -> Result<Self, String> {
        let log_target = if build_file.trim().is_empty() {
            "bd-rust-watcher"
        } else {
            "overlay-rust-build"
        };
        let build_dir = paths::build_dir().ok_or("build directory not found")?;
        let stop = Arc::new(AtomicBool::new(false));
        let active_build_file = Arc::new(Mutex::new(build_file.trim().to_string()));
        let stop_for_thread = stop.clone();
        let active_for_thread = active_build_file.clone();
        let app_for_thread = app.clone();
        let log_target_for_thread = log_target;

        let thread = thread::spawn(move || {
            if let Err(error) = watch_build_dir(
                app_for_thread,
                build_dir,
                active_for_thread,
                stop_for_thread,
                log_target_for_thread,
            ) {
                log::error!(target: log_target_for_thread, "watcher stopped: {error}");
            }
        });

        Ok(Self {
            stop,
            thread: Some(thread),
            active_build_file,
            log_target,
        })
    }

    pub fn set_active_build_file(&self, build_file: &str) {
        if let Ok(mut active) = self.active_build_file.lock() {
            *active = build_file.trim().to_string();
        }
    }

    pub fn stop(mut self) {
        log::info!(target: self.log_target, "stop requested");
        self.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}

fn watch_build_dir(
    app: AppHandle,
    build_dir: std::path::PathBuf,
    active_build_file: Arc<Mutex<String>>,
    stop: Arc<AtomicBool>,
    log_target: &'static str,
) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let mut watcher = RecommendedWatcher::new(
        move |result| {
            let _ = tx.send(result);
        },
        notify::Config::default(),
    )
    .map_err(|error| error.to_string())?;

    watcher
        .watch(&build_dir, RecursiveMode::Recursive)
        .map_err(|error| error.to_string())?;
    log::info!(
        target: log_target,
        "watching {}",
        build_dir.display()
    );

    let mut pending = false;
    let mut last_activity = Instant::now();

    while !stop.load(Ordering::Relaxed) {
        match rx.recv_timeout(Duration::from_millis(100)) {
            Ok(Ok(event)) => {
                if should_handle_build_event(&build_dir, &event) {
                    pending = true;
                    last_activity = Instant::now();
                }
            }
            Ok(Err(error)) => {
                log::error!(target: log_target, "notify error: {error}");
                return Err(error.to_string());
            }
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                if pending && last_activity.elapsed() >= Duration::from_millis(DEBOUNCE_MS) {
                    log::debug!(target: log_target, "build files changed, emitting updates");
                    emit_build_updates(&app, &active_build_file);
                    pending = false;
                }
            }
        }
    }

    Ok(())
}

fn should_handle_build_event(build_dir: &Path, event: &notify::Event) -> bool {
    let relevant = matches!(
        event.kind,
        EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
    );
    if !relevant {
        return false;
    }

    event.paths.iter().any(|path| {
        path.extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| ext.eq_ignore_ascii_case("json"))
            && path.starts_with(build_dir)
    })
}

fn emit_build_updates(app: &AppHandle, active_build_file: &Arc<Mutex<String>>) {
    let files = list_build_files();
    let _ = app.emit("build-files-changed", files);

    let active = active_build_file
        .lock()
        .map(|value| value.clone())
        .unwrap_or_default();
    if active.is_empty() {
        return;
    }

    let _ = app.emit("build-changed", BuildChangedPayload { build_file: active });
}
