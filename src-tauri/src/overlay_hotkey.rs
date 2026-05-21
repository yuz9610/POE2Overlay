use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::settings::{default_overlay_hotkey, AppSettings};

fn emit_status(app: &AppHandle, status: &OverlayHotkeyStatus) {
    log::debug!(
        target: "overlay_hotkey",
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
                target: "overlay_hotkey",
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
                        target: "overlay_hotkey",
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
                        target: "overlay_hotkey",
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
        let settings = crate::settings::load().unwrap_or_default();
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
                target: "overlay_hotkey",
                "unregistered overlay hotkey: {shortcut}"
            );
        }
        Ok(())
    }
}

pub fn toggle_overlay(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        log::warn!(target: "overlay_hotkey", "toggle skipped: main window missing");
        return;
    };

    let visible = window.is_visible().unwrap_or(true);
    if visible {
        crate::persist_current_window_state(&window);
        let _ = window.hide();
        log::debug!(target: "overlay_hotkey", "toggle hide");
        return;
    }

    crate::show_main_window(app);
    let _ = app.emit("overlay-hotkey-show", ());
    log::debug!(target: "overlay_hotkey", "toggle show");
}
