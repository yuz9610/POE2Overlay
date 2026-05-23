use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::settings::{self, WindowState};
use crate::settings::{default_overlay_hotkey, AppSettings};

fn emit_status(app: &AppHandle, status: &OverlayHotkeyStatus) {
    log::debug!(
        target: "overlay-rust-hotkey",
        "status changed enabled={} registered={} shortcut={}",
        status.enabled,
        status.registered,
        status.shortcut
    );
    let _ = app.emit("overlay-hotkey-status-changed", status);
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayHotkeyStatus {
    pub enabled: bool,
    pub shortcut: String,
    pub registered: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
struct HotkeyHiddenSnapshot {
    compact: bool,
    frame: WindowState,
}

static HOTKEY_HIDDEN_SNAPSHOT: Mutex<Option<HotkeyHiddenSnapshot>> = Mutex::new(None);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayHotkeyVisiblePayload {
    pub compact: bool,
}

fn capture_hotkey_hidden_snapshot(window: &WebviewWindow) -> Option<HotkeyHiddenSnapshot> {
    let frame = crate::current_window_state(window)?;
    Some(HotkeyHiddenSnapshot {
        compact: crate::is_compact_window_mode(),
        frame,
    })
}

fn persist_hotkey_hidden_snapshot(snapshot: &HotkeyHiddenSnapshot) {
    if snapshot.compact {
        let Ok(mut settings) = settings::load() else {
            return;
        };
        settings.compact_mode = true;
        settings.compact_ball_state = Some(snapshot.frame.clone());
        let _ = settings::save(&settings);
        return;
    }

    let _ = settings::save_window_state(snapshot.frame.clone());
}

fn restore_hotkey_hidden_snapshot(window: &WebviewWindow, snapshot: &HotkeyHiddenSnapshot) {
    let source = if snapshot.compact {
        "hotkey-show-compact"
    } else {
        "hotkey-show-overlay"
    };
    crate::window_state::apply_window_frame(window, snapshot.frame.clone(), source);
    crate::set_compact_window_mode(snapshot.compact);
}

fn load_hotkey_hidden_snapshot_from_settings() -> Option<HotkeyHiddenSnapshot> {
    let settings = settings::load().ok()?;
    if settings.compact_mode {
        let frame = settings.compact_ball_state?;
        return Some(HotkeyHiddenSnapshot {
            compact: true,
            frame,
        });
    }

    let frame = settings.window_state?;
    Some(HotkeyHiddenSnapshot {
        compact: false,
        frame,
    })
}

pub struct OverlayHotkeyManager {
    active_shortcut: Mutex<Option<String>>,
    status: Mutex<OverlayHotkeyStatus>,
}

impl OverlayHotkeyManager {
    pub fn new() -> Self {
        Self {
            active_shortcut: Mutex::new(None),
            status: Mutex::new(OverlayHotkeyStatus {
                enabled: true,
                shortcut: default_overlay_hotkey(),
                registered: false,
                error: None,
            }),
        }
    }

    pub fn status(&self) -> OverlayHotkeyStatus {
        self.status
            .lock()
            .map(|status| status.clone())
            .unwrap_or_else(|_| OverlayHotkeyStatus {
                enabled: false,
                shortcut: String::new(),
                registered: false,
                error: Some("hotkey status lock poisoned".to_string()),
            })
    }

    pub fn apply(&self, app: &AppHandle, settings: &AppSettings) -> OverlayHotkeyStatus {
        let shortcut = settings.overlay_hotkey.trim().to_string();
        let enabled = settings.overlay_hotkey_enabled && !shortcut.is_empty();

        if let Err(error) = self.unregister_active(app) {
            log::warn!(
                target: "overlay-rust-hotkey",
                "failed to unregister previous shortcut: {error}"
            );
        }

        let next_status = if !enabled {
            OverlayHotkeyStatus {
                enabled: false,
                shortcut,
                registered: false,
                error: None,
            }
        } else {
            match app
                .global_shortcut()
                .on_shortcut(shortcut.as_str(), |app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        toggle_overlay(app);
                    }
                }) {
                Ok(()) => {
                    log::info!(
                        target: "overlay-rust-hotkey",
                        "registered overlay hotkey: {shortcut}"
                    );
                    if let Ok(mut active) = self.active_shortcut.lock() {
                        *active = Some(shortcut.clone());
                    }
                    OverlayHotkeyStatus {
                        enabled: true,
                        shortcut,
                        registered: true,
                        error: None,
                    }
                }
                Err(error) => {
                    log::warn!(
                        target: "overlay-rust-hotkey",
                        "failed to register overlay hotkey {shortcut}: {error}"
                    );
                    OverlayHotkeyStatus {
                        enabled: true,
                        shortcut: shortcut.clone(),
                        registered: false,
                        error: Some(format!("無法註冊熱鍵 {shortcut}：{error}")),
                    }
                }
            }
        };

        if let Ok(mut status) = self.status.lock() {
            *status = next_status.clone();
        }
        emit_status(app, &next_status);
        next_status
    }

    pub fn retry(&self, app: &AppHandle) -> OverlayHotkeyStatus {
        let settings = settings::load().unwrap_or_default();
        self.apply(app, &settings)
    }

    fn unregister_active(&self, app: &AppHandle) -> Result<(), String> {
        let previous = self
            .active_shortcut
            .lock()
            .map_err(|e| e.to_string())?
            .take();
        if let Some(shortcut) = previous {
            app.global_shortcut()
                .unregister(shortcut.as_str())
                .map_err(|e| e.to_string())?;
            log::debug!(
                target: "overlay-rust-hotkey",
                "unregistered overlay hotkey: {shortcut}"
            );
        }
        Ok(())
    }
}

pub fn toggle_overlay(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        log::warn!(target: "overlay-rust-hotkey", "toggle skipped: main window missing");
        return;
    };

    let visible = window.is_visible().unwrap_or(true);
    if visible {
        let Some(snapshot) = capture_hotkey_hidden_snapshot(&window) else {
            log::warn!(
                target: "overlay-rust-hotkey",
                "hide skipped snapshot: invalid current window frame"
            );
            let _ = window.hide();
            return;
        };

        persist_hotkey_hidden_snapshot(&snapshot);
        if let Ok(mut hidden) = HOTKEY_HIDDEN_SNAPSHOT.lock() {
            *hidden = Some(snapshot.clone());
        }

        log::info!(
            target: "overlay-rust-hotkey",
            "overlay hidden compact={} x={} y={} w={} h={}",
            snapshot.compact,
            snapshot.frame.x,
            snapshot.frame.y,
            snapshot.frame.width,
            snapshot.frame.height
        );
        let _ = window.hide();
        return;
    }

    let snapshot = HOTKEY_HIDDEN_SNAPSHOT
        .lock()
        .ok()
        .and_then(|mut hidden| hidden.take())
        .or_else(load_hotkey_hidden_snapshot_from_settings);

    let Some(snapshot) = snapshot else {
        crate::show_main_window(app);
        log::warn!(
            target: "overlay-rust-hotkey",
            "overlay shown without snapshot; using current frame"
        );
        return;
    };

    restore_hotkey_hidden_snapshot(&window, &snapshot);
    crate::show_main_window(app);
    let _ = app.emit(
        "overlay-hotkey-visible",
        OverlayHotkeyVisiblePayload {
            compact: snapshot.compact,
        },
    );
    log::info!(
        target: "overlay-rust-hotkey",
        "overlay shown compact={} x={} y={} w={} h={}",
        snapshot.compact,
        snapshot.frame.x,
        snapshot.frame.y,
        snapshot.frame.width,
        snapshot.frame.height
    );
}
