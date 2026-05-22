use crate::settings::WindowState;
use tauri::{PhysicalPosition, PhysicalSize, Position, Size, WebviewWindow};

const MIN_WINDOW_WIDTH: u32 = 200;
const MIN_WINDOW_HEIGHT: u32 = 120;
const COMPACT_BALL_MAX_SIZE: u32 = 52;
const COMPACT_BALL_MIN_SIZE: u32 = 40;
const DEFAULT_WINDOW_WIDTH: u32 = 420;
const DEFAULT_WINDOW_HEIGHT: u32 = 340;
const DEFAULT_WINDOW_OFFSET_X: i32 = 40;
const DEFAULT_WINDOW_OFFSET_Y: i32 = 80;

pub(crate) fn is_compact_ball_state(state: &WindowState) -> bool {
    state.width >= COMPACT_BALL_MIN_SIZE
        && state.width <= COMPACT_BALL_MAX_SIZE + 8
        && state.height >= COMPACT_BALL_MIN_SIZE
        && state.height <= COMPACT_BALL_MAX_SIZE + 8
}

pub(crate) fn valid_window_state(state: &WindowState) -> bool {
    is_compact_ball_state(state)
        || (state.width >= MIN_WINDOW_WIDTH && state.height >= MIN_WINDOW_HEIGHT)
}

fn primary_work_area(window: &WebviewWindow) -> (i32, i32, u32, u32) {
    let monitor = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten());

    if let Some(monitor) = monitor {
        let work = monitor.work_area();
        return (
            work.position.x,
            work.position.y,
            work.size.width,
            work.size.height,
        );
    }

    log::warn!(target: "app", "no monitor detected; using fallback work area");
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
    state: WindowState,
    work_x: i32,
    work_y: i32,
    work_w: u32,
    work_h: u32,
) -> WindowState {
    let width = state.width.clamp(MIN_WINDOW_WIDTH, work_w);
    let height = state.height.clamp(MIN_WINDOW_HEIGHT, work_h);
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

fn default_window_state(work_x: i32, work_y: i32, work_w: u32, work_h: u32) -> WindowState {
    WindowState {
        x: work_x + DEFAULT_WINDOW_OFFSET_X,
        y: work_y + DEFAULT_WINDOW_OFFSET_Y,
        width: DEFAULT_WINDOW_WIDTH.min(work_w),
        height: DEFAULT_WINDOW_HEIGHT.min(work_h),
    }
}

pub(crate) fn normalize_window_state(
    window: &WebviewWindow,
    state: WindowState,
    source: &str,
) -> WindowState {
    if is_compact_ball_state(&state) {
        let (work_x, work_y, work_w, work_h) = primary_work_area(window);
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

    if !valid_window_state(&state) {
        let (work_x, work_y, work_w, work_h) = primary_work_area(window);
        let fallback = default_window_state(work_x, work_y, work_w, work_h);
        log::warn!(
            target: "app",
            "invalid {source} window size ({}x{}); using default frame x={} y={} w={} h={}",
            state.width,
            state.height,
            fallback.x,
            fallback.y,
            fallback.width,
            fallback.height
        );
        return fallback;
    }

    let (work_x, work_y, work_w, work_h) = primary_work_area(window);
    if window_intersects_work_area(&state, work_x, work_y, work_w, work_h) {
        return state;
    }

    log::warn!(
        target: "app",
        "off-screen {source} window (x={} y={} w={} h={}); clamping to primary work area",
        state.x,
        state.y,
        state.width,
        state.height
    );
    let clamped = clamp_window_state_to_work_area(state, work_x, work_y, work_w, work_h);
    if window_intersects_work_area(&clamped, work_x, work_y, work_w, work_h) {
        log::warn!(
            target: "app",
            "clamped {source} window frame to x={} y={} w={} h={}",
            clamped.x,
            clamped.y,
            clamped.width,
            clamped.height,
        );
        return clamped;
    }

    let fallback = default_window_state(work_x, work_y, work_w, work_h);
    log::warn!(
        target: "app",
        "clamped {source} window still off-screen; using default frame x={} y={} w={} h={}",
        fallback.x,
        fallback.y,
        fallback.width,
        fallback.height
    );
    fallback
}

pub(crate) fn apply_window_frame(window: &WebviewWindow, state: WindowState, source: &str) {
    let normalized = normalize_window_state(window, state, source);
    log::info!(
        target: "app",
        "apply {source} window frame x={} y={} w={} h={}",
        normalized.x,
        normalized.y,
        normalized.width,
        normalized.height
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
            log::warn!(target: "app", "main window was hidden at startup; showing");
        }
        Err(error) => {
            log::warn!(
                target: "app",
                "main window visibility check failed: {error}; attempting show"
            );
        }
        Ok(true) => {}
    }

    if let Ok(true) = window.is_minimized() {
        log::info!(target: "app", "main window was minimized at startup; restoring");
    }

    let _ = window.show();
    let _ = window.unminimize();
    let _ = window.set_focus();

    if let (Ok(position), Ok(size)) = (window.outer_position(), window.outer_size()) {
        log::info!(
            target: "app",
            "main window visible after startup x={} y={} w={} h={}",
            position.x,
            position.y,
            size.width,
            size.height
        );
    }
}
