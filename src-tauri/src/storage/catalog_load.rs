use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use super::error::StorageError;

/// Per catalog JSON read (skills, modifiers, reminders, …).
pub const CATALOG_READ_TIMEOUT: Duration = Duration::from_secs(30);

/// Full areas catalog (areas.json + season_rewards.json).
pub const AREAS_CATALOG_TIMEOUT: Duration = Duration::from_secs(45);

pub fn run_timed<T, F>(label: &str, timeout: Duration, f: F) -> Result<T, StorageError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, StorageError> + Send + 'static,
{
    log::debug!(target: "overlay-rust-catalog", "read start: {label}");
    let started = std::time::Instant::now();
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let _ = tx.send(f());
    });

    match rx.recv_timeout(timeout) {
        Ok(Ok(value)) => {
            log::info!(
                target: "overlay-rust-catalog",
                "read ok: {label} ({:.2}s)",
                started.elapsed().as_secs_f64()
            );
            Ok(value)
        }
        Ok(Err(error)) => {
            log::error!(
                target: "overlay-rust-catalog",
                "read failed: {label} ({:.2}s): {error}",
                started.elapsed().as_secs_f64()
            );
            Err(error)
        }
        Err(mpsc::RecvTimeoutError::Timeout) => {
            log::error!(
                target: "overlay-rust-catalog",
                "read timed out: {label} after {}s",
                timeout.as_secs()
            );
            Err(StorageError::TimedOut {
                resource: label.to_string(),
                timeout_secs: timeout.as_secs(),
            })
        }
        Err(mpsc::RecvTimeoutError::Disconnected) => {
            log::error!(target: "overlay-rust-catalog", "read thread dropped: {label}");
            Err(StorageError::InvalidResource(format!(
                "catalog read thread dropped: {label}"
            )))
        }
    }
}
