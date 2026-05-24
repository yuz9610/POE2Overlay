//! Application file logging (distinct from PoE2 `Client.txt` parsing in `client_log.rs`).

use std::fs::{create_dir_all, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;

use chrono::Local;
use log::{Level, LevelFilter, Log, Metadata, Record, SetLoggerError};

use crate::paths;

static LOG_PATH: Mutex<Option<PathBuf>> = Mutex::new(None);

struct FileLogger;

static LOGGER: FileLogger = FileLogger;

impl Log for FileLogger {
    fn enabled(&self, metadata: &Metadata) -> bool {
        metadata.level() <= log::max_level()
    }

    fn log(&self, record: &Record) {
        if !self.enabled(record.metadata()) {
            return;
        }

        let timestamp = Local::now().format("%Y-%m-%dT%H:%M:%S%.3f");
        let line = format!(
            "{} [{:5}] {}: {}\n",
            timestamp,
            record.level(),
            record.target(),
            record.args()
        );

        if record.level() <= Level::Warn {
            eprint!("{line}");
        }

        let Ok(guard) = LOG_PATH.lock() else {
            return;
        };
        let Some(path) = guard.as_ref() else {
            return;
        };
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = file.write_all(line.as_bytes());
        }
    }

    fn flush(&self) {}
}

fn level_from_env() -> Option<LevelFilter> {
    std::env::var("POE2OVERLAY_LOG")
        .ok()
        .and_then(|raw| match raw.to_ascii_lowercase().as_str() {
            "error" => Some(LevelFilter::Error),
            "warn" => Some(LevelFilter::Warn),
            "info" => Some(LevelFilter::Info),
            "debug" => Some(LevelFilter::Debug),
            "trace" => Some(LevelFilter::Trace),
            _ => None,
        })
}

#[derive(Debug, Clone, Copy)]
pub enum AppLogKind {
    Overlay,
    BdManager,
    CatalogDev,
}

impl AppLogKind {
    fn log_filename(self) -> &'static str {
        match self {
            Self::Overlay => "overlay.log",
            Self::BdManager => "bd_manager.log",
            Self::CatalogDev => "catalog_dev.log",
        }
    }
}

pub fn init_for(kind: AppLogKind, dev_mode: bool) -> Result<(), SetLoggerError> {
    let dir = paths::log_dir();
    let _ = create_dir_all(&dir);
    let log_path = dir.join(kind.log_filename());

    if let Ok(mut guard) = LOG_PATH.lock() {
        *guard = Some(log_path.clone());
    }

    log::set_logger(&LOGGER)?;
    let level = level_from_env().unwrap_or(if dev_mode {
        LevelFilter::Debug
    } else {
        LevelFilter::Info
    });
    log::set_max_level(level);
    let target = match kind {
        AppLogKind::Overlay => "overlay-rust-app",
        AppLogKind::BdManager => "bd-rust-app",
        AppLogKind::CatalogDev => "catalog-dev-rust-app",
    };
    log::info!(
        target: target,
        "logging initialized kind={kind:?} data_dir={} path={} level={level}",
        paths::data_dir().display(),
        log_path.display()
    );
    Ok(())
}

pub fn init(dev_mode: bool) -> Result<(), SetLoggerError> {
    init_for(AppLogKind::Overlay, dev_mode)
}
