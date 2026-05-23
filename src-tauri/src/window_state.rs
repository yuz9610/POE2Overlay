use crate::settings::WindowState;
use tauri::{PhysicalPosition, PhysicalSize, Position, Size, WebviewWindow};

const OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH: f64 = 320.0;
const OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT: f64 = 280.0;
const DEFAULT_OVERLAY_LOGICAL_WIDTH: f64 = 420.0;
const DEFAULT_OVERLAY_LOGICAL_HEIGHT: f64 = 340.0;
const COMPACT_BALL_LOGICAL_SIZE: f64 = 52.0;
const COMPACT_BALL_MIN_LOGICAL: f64 = 40.0;
const DEFAULT_WINDOW_OFFSET_X: i32 = 40;
const DEFAULT_WINDOW_OFFSET_Y: i32 = 80;

fn window_scale_factor(window: &WebviewWindow) -> f64 {
    window.scale_factor().unwrap_or(1.0)
}

fn overlay_min_physical(window: &WebviewWindow) -> (u32, u32) {
    let scale = window_scale_factor(window);
    (
        (OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH * scale).round() as u32,
        (OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT * scale).round() as u32,
    )
}

pub(crate) fn is_compact_ball_state(window: &WebviewWindow, state: &WindowState) -> bool {
    let scale = window_scale_factor(window);
    let max = ((COMPACT_BALL_LOGICAL_SIZE + 8.0) * scale).round() as u32;
    let min = (COMPACT_BALL_MIN_LOGICAL * scale).round() as u32;
    state.width >= min
        && state.width <= max
        && state.height >= min
        && state.height <= max
}

pub(crate) fn valid_window_state(window: &WebviewWindow, state: &WindowState) -> bool {
    if is_compact_ball_state(window, state) {
        return true;
    }
    let (min_w, min_h) = overlay_min_physical(window);
    state.width >= min_w && state.height >= min_h
}

fn window_work_area(window: &WebviewWindow) -> (i32, i32, u32, u32) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    if let Some(monitor) = monitor {
        let work = monitor.work_area();
        return (
            work.position.x,
            work.position.y,
            work.size.width,
            work.size.height,
        );
    }

    log::warn!(target: "overlay-rust-app", "no monitor detected; using fallback work area");
    (0, 0, 1920, 1080)
}

fn window_intersects_work_area(
    state: &WindowState,
    work_x: i32,
    work_y: i32,
    work_w: u32,
    work_h: u32,
) -> bool {
    let win_right = state.x.saturating_add(state.width as i32);
    let win_bottom = state.y.saturating_add(state.height as i32);
    let work_right = work_x.saturating_add(work_w as i32);
    let work_bottom = work_y.saturating_add(work_h as i32);

    state.x < work_right
        && win_right > work_x
        && state.y < work_bottom
        && win_bottom > work_y
}

fn clamp_window_state_to_work_area(
    window: &WebviewWindow,
    state: WindowState,
    work_x: i32,
    work_y: i32,
    work_w: u32,
    work_h: u32,
) -> WindowState {
    let (min_w, min_h) = if is_compact_ball_state(window, &state) {
        let scale = window_scale_factor(window);
        let min = (COMPACT_BALL_MIN_LOGICAL * scale).round() as u32;
        (min, min)
    } else {
        overlay_min_physical(window)
    };
    let width = state.width.clamp(min_w, work_w);
    let height = state.height.clamp(min_h, work_h);
    let max_x = work_x + work_w as i32 - width as i32;
    let max_y = work_y + work_h as i32 - height as i32;
    let x = state.x.clamp(work_x, max_x.max(work_x));
    let y = state.y.clamp(work_y, max_y.max(work_y));

    WindowState {
        x,
        y,
        width,
        height,
    }
}

fn default_window_state(
    window: &WebviewWindow,
    work_x: i32,
    work_y: i32,
    work_w: u32,
    work_h: u32,
) -> WindowState {
    let scale = window_scale_factor(window);
    let width = (DEFAULT_OVERLAY_LOGICAL_WIDTH * scale).round() as u32;
    let height = (DEFAULT_OVERLAY_LOGICAL_HEIGHT * scale).round() as u32;
    WindowState {
        x: work_x + DEFAULT_WINDOW_OFFSET_X,
        y: work_y + DEFAULT_WINDOW_OFFSET_Y,
        width: width.min(work_w),
        height: height.min(work_h),
    }
}

pub(crate) fn normalize_window_state(
    window: &WebviewWindow,
    state: WindowState,
    source: &str,
) -> WindowState {
    if is_compact_ball_state(window, &state) {
        let (work_x, work_y, work_w, work_h) = window_work_area(window);
        let width = state.width;
        let height = state.height;
        let max_x = work_x + work_w as i32 - width as i32;
        let max_y = work_y + work_h as i32 - height as i32;
        return WindowState {
            x: state.x.clamp(work_x, max_x.max(work_x)),
            y: state.y.clamp(work_y, max_y.max(work_y)),
            width,
            height,
        };
    }

    if !valid_window_state(window, &state) {
        let (work_x, work_y, work_w, work_h) = window_work_area(window);
        let fallback = default_window_state(window, work_x, work_y, work_w, work_h);
        log::warn!(
            target: "overlay-rust-window",
            "invalid {source} window size ({}x{} scale={}); using default frame x={} y={} w={} h={}",
            state.width,
            state.height,
            window_scale_factor(window),
            fallback.x,
            fallback.y,
            fallback.width,
            fallback.height
        );
        return fallback;
    }

    let (work_x, work_y, work_w, work_h) = window_work_area(window);
    if window_intersects_work_area(&state, work_x, work_y, work_w, work_h) {
        let prev_x = state.x;
        let prev_y = state.y;
        let clamped =
            clamp_window_state_to_work_area(window, state, work_x, work_y, work_w, work_h);
        if clamped.x != prev_x || clamped.y != prev_y {
            log::debug!(
                target: "overlay-rust-window",
                "normalize {source} nudge x={} y={} -> x={} y={} w={} h={} \
                 work_area x={} y={} w={} h={}",
                prev_x,
                prev_y,
                clamped.x,
                clamped.y,
                clamped.width,
                clamped.height,
                work_x,
                work_y,
                work_w,
                work_h
            );
        }
        return clamped;
    }

    log::warn!(
        target: "overlay-rust-window",
        "off-screen {source} window (x={} y={} w={} h={}); clamping to primary work area",
        state.x,
        state.y,
        state.width,
        state.height
    );
    let clamped = clamp_window_state_to_work_area(window, state, work_x, work_y, work_w, work_h);
    if window_intersects_work_area(&clamped, work_x, work_y, work_w, work_h) {
        log::debug!(
            target: "overlay-rust-window",
            "clamped {source} window frame to x={} y={} w={} h={}",
            clamped.x,
            clamped.y,
            clamped.width,
            clamped.height,
        );
        return clamped;
    }

    let fallback = default_window_state(window, work_x, work_y, work_w, work_h);
    log::warn!(
        target: "overlay-rust-window",
        "clamped {source} window still off-screen; using default frame x={} y={} w={} h={}",
        fallback.x,
        fallback.y,
        fallback.width,
        fallback.height
    );
    fallback
}

pub(crate) fn log_layout_snapshot(
    window: &WebviewWindow,
    event: &str,
    compact_mode: bool,
) {
    let scale = window_scale_factor(window);
    let (work_x, work_y, work_w, work_h) = window_work_area(window);
    match (window.outer_position(), window.outer_size()) {
        (Ok(position), Ok(size)) => {
            let state = WindowState {
                x: position.x,
                y: position.y,
                width: size.width,
                height: size.height,
            };
            let is_ball = is_compact_ball_state(window, &state);
            let (overlay_min_w, overlay_min_h) = overlay_min_physical(window);
            let ball_phys = (COMPACT_BALL_LOGICAL_SIZE * scale).round() as u32;
            let ball_max = ((COMPACT_BALL_LOGICAL_SIZE + 8.0) * scale).round() as u32;
            log::debug!(
                target: "overlay-rust-window",
                "snapshot {event} compact_mode={compact_mode} scale={scale} \
                 frame x={} y={} w={} h={} is_ball={} ball_phys={} ball_max={} \
                 overlay_min={}x{} work_area x={} y={} w={} h={}",
                position.x,
                position.y,
                size.width,
                size.height,
                is_ball,
                ball_phys,
                ball_max,
                overlay_min_w,
                overlay_min_h,
                work_x,
                work_y,
                work_w,
                work_h
            );
        }
        _ => log::warn!(target: "overlay-rust-window", "snapshot {event} frame unavailable"),
    }
}

pub(crate) fn apply_window_frame(window: &WebviewWindow, state: WindowState, source: &str) {
    let normalized = normalize_window_state(window, state, source);
    log::debug!(
        target: "overlay-rust-window",
        "apply {source} window frame x={} y={} w={} h={} scale={}",
        normalized.x,
        normalized.y,
        normalized.width,
        normalized.height,
        window_scale_factor(window)
    );

    let _ = window.set_size(Size::Physical(PhysicalSize {
        width: normalized.width,
        height: normalized.height,
    }));
    let _ = window.set_position(Position::Physical(PhysicalPosition {
        x: normalized.x,
        y: normalized.y,
    }));
}

pub(crate) fn ensure_main_window_visible(window: &WebviewWindow) {
    match window.is_visible() {
        Ok(false) => {
            log::warn!(target: "overlay-rust-app", "main window was hidden at startup; showing");
        }
        Err(error) => {
            log::warn!(
                target: "overlay-rust-app",
                "main window visibility check failed: {error}; attempting show"
            );
        }
        Ok(true) => {}
    }

    if let Ok(true) = window.is_minimized() {
        log::info!(target: "overlay-rust-app", "main window was minimized at startup; restoring");
    }

    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();

    if let (Ok(position), Ok(size)) = (window.outer_position(), window.outer_size()) {
        log::debug!(
            target: "overlay-rust-window",
            "main window visible after startup x={} y={} w={} h={} scale={}",
            position.x,
            position.y,
            size.width,
            size.height,
            window_scale_factor(window)
        );
    }
}
