import { invoke } from "@tauri-apps/api/core";
import {
  CATALOG_INVOKE_TIMEOUT_MS,
  GEM_DATA_INVOKE_TIMEOUT_MS,
  invokeWithTimeout,
} from "./invokeTimeout";
import { listen } from "@tauri-apps/api/event";
import {
  currentMonitor,
  getCurrentWindow,
  LogicalSize,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";
import { applyOverlayWindowLayout } from "../app/overlayWindowLayout/apply";
import { logicalToPhysical } from "../app/overlayWindowLayout/coordinates";
import type { FloatingHintPlacement } from "../app/floatingHintLayout";
import {
  computeCompactBallFrame,
  DEFAULT_FLOATING_HINT_PLACEMENT,
  getBallScreenRect,
  type ScreenRect,
  type WorkAreaRect,
} from "../app/floatingHintLayout";
import type {
  AreaEvent,
  AppSettings,
  AreasCatalogSummary,
  BuildGearPlan,
  BuildInfo,
  CharacterInfo,
  ClientLogEvent,
  ClientTxtActivity,
  DismissedReminders,
  FlaskReminderConfig,
  GemReminderConfig,
  CollectionTaskItem,
  GearCatalogSummary,
  ModifierFamilyEntry,
  OverlayHotkeyStatus,
  ProcessStats,
  ProfilesState,
  WatcherStatus,
  WindowState,
} from "../types";
import type { GemData } from "../utils/gemIndex";

export interface EquipmentRecommendation {
  baseNames: string[];
  affixes: {
    modFamily: string;
    tierLabel?: string | null;
  }[];
}

export interface WindowFrameState {
  position: PhysicalPosition;
  size: PhysicalSize;
}

export interface FloatingBallAnchorOffset {
  x: number;
  y: number;
}

export interface MinimizeToBallResult {
  frame: WindowFrameState;
  anchorOffset: FloatingBallAnchorOffset;
}

const MIN_OVERLAY_WIDTH = 200;
const MIN_OVERLAY_HEIGHT = 120;

export function isValidOverlayFrame(frame: WindowFrameState): boolean {
  return (
    frame.size.width >= MIN_OVERLAY_WIDTH &&
    frame.size.height >= MIN_OVERLAY_HEIGHT
  );
}

export function setCompactWindowMode(compact: boolean) {
  return invoke("set_compact_window_mode", { compact });
}

export function setWalkthroughSessionActive(active: boolean) {
  return invoke("set_walkthrough_session_active", { active });
}

export function persistOverlayWindowState() {
  return invoke("persist_overlay_window_state");
}

export function cancelPendingWindowStateSaves() {
  return invoke("cancel_pending_window_state_saves");
}

export function saveCompactSession(
  ballState: WindowState,
  anchorOffset: FloatingBallAnchorOffset,
) {
  return invoke("save_compact_session", { ballState, anchorOffset });
}

export function clearCompactSession() {
  return invoke("clear_compact_session");
}

export async function loadPersistedOverlayWindowFrame(): Promise<WindowFrameState | null> {
  const settings = await loadSettings();
  const state = settings.windowState;
  if (
    !state ||
    state.width < MIN_OVERLAY_WIDTH ||
    state.height < MIN_OVERLAY_HEIGHT
  ) {
    return null;
  }

  return {
    position: new PhysicalPosition(state.x, state.y),
    size: new PhysicalSize(state.width, state.height),
  };
}

export function settingsFileExists() {
  return invoke<boolean>("settings_file_exists");
}

export function loadSettings() {
  return invoke<AppSettings>("load_settings");
}

export function saveSettings(settings: AppSettings) {
  return invoke("save_settings", { settings });
}

export function getOverlayHotkeyStatus() {
  return invoke<OverlayHotkeyStatus>("get_overlay_hotkey_status");
}

export function reapplyOverlayHotkey() {
  return invoke<OverlayHotkeyStatus>("reapply_overlay_hotkey");
}

export function loadCharacter() {
  return invoke<CharacterInfo | null>("load_character");
}

export function listProfiles() {
  return invoke<ProfilesState>("list_profiles");
}

export function switchProfile(name: string) {
  return invoke("switch_profile", { name });
}

export function setActiveProfileBuildFile(buildFile: string) {
  return invoke("set_active_profile_build_file", { buildFile });
}

export function detectClientTxt() {
  return invoke<string | null>("detect_client_txt");
}

export function listBuildFiles() {
  return invoke<string[]>("list_build_files");
}

export function loadBuildInfo(buildFile: string) {
  return invoke<BuildInfo | null>("load_build_info", { buildFile });
}

export function saveBuildInfo(buildFile: string, build: BuildInfo) {
  return invoke<void>("save_build_info", { buildFile, build });
}

export function loadAreasCatalogSummary() {
  return invokeWithTimeout<AreasCatalogSummary>(
    "load_areas_catalog_summary",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadModifierFamilies() {
  return invokeWithTimeout<ModifierFamilyEntry[]>(
    "load_modifier_families",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadGearCatalog() {
  return invokeWithTimeout<GearCatalogSummary>(
    "load_gear_catalog",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadFlaskReminders() {
  return invokeWithTimeout<FlaskReminderConfig[]>(
    "load_flask_reminders",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadGemReminders() {
  return invokeWithTimeout<GemReminderConfig[]>(
    "load_gem_reminders",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadGemData() {
  return invokeWithTimeout<GemData>(
    "load_gem_data",
    undefined,
    GEM_DATA_INVOKE_TIMEOUT_MS,
  );
}

export function getEquipmentRecommendation(
  gear: BuildGearPlan,
  characterLevel: number,
) {
  return invokeWithTimeout<EquipmentRecommendation>(
    "get_equipment_recommendation",
    { gear, characterLevel },
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function reloadAreaHints(buildFile: string) {
  return invoke("reload_area_hints", { buildFile });
}

export function startWatcher(path: string, devMode: boolean) {
  return invoke<AreaEvent | null>("start_watcher", { path, devMode });
}

export function stopWatcher() {
  return invoke("stop_watcher");
}

export function startBuildWatcher(buildFile: string) {
  return invoke("start_build_watcher", { buildFile });
}

export function stopBuildWatcher() {
  return invoke("stop_build_watcher");
}

export function setActiveBuildWatch(buildFile: string) {
  return invoke("set_active_build_watch", { buildFile });
}

export function listCollectionTasks() {
  return invoke<CollectionTaskItem[]>("list_collection_tasks");
}

export function setCollectionTaskCompleted(id: string, completed: boolean) {
  return invoke("set_collection_task_completed", { id, completed });
}

export function getDismissedReminders() {
  return invoke<DismissedReminders>("get_dismissed_reminders");
}

export function dismissFlaskReminderInProfile(level: number) {
  return invoke("dismiss_flask_reminder", { level });
}

export function dismissGemReminderInProfile(skillLevel: number) {
  return invoke("dismiss_gem_reminder", { skillLevel });
}

export function getProcessStats() {
  return invoke<ProcessStats>("get_process_stats");
}

export function onWatcherStatus(callback: (status: WatcherStatus) => void) {
  return listen<WatcherStatus>("watcher-status", (event) => callback(event.payload));
}

export function onAreaChanged(callback: (area: AreaEvent) => void) {
  return listen<AreaEvent>("area-changed", (event) => callback(event.payload));
}

export function onCharacterChanged(callback: (character: CharacterInfo) => void) {
  return listen<CharacterInfo>("character-changed", (event) =>
    callback(event.payload),
  );
}

export function onProfileChanged(callback: (profiles: ProfilesState) => void) {
  return listen<ProfilesState>("profile-changed", (event) =>
    callback(event.payload),
  );
}

export function onClientLogLine(callback: (line: ClientLogEvent) => void) {
  return listen<ClientLogEvent>("client-log-line", (event) =>
    callback(event.payload),
  );
}

export function onClientTxtActivity(callback: (activity: ClientTxtActivity) => void) {
  return listen<ClientTxtActivity>("client-txt-activity", (event) =>
    callback(event.payload),
  );
}

export interface BuildChangedEvent {
  buildFile: string;
}

export function onBuildChanged(callback: (payload: BuildChangedEvent) => void) {
  return listen<BuildChangedEvent>("build-changed", (event) =>
    callback(event.payload),
  );
}

export function onBuildFilesChanged(callback: (files: string[]) => void) {
  return listen<string[]>("build-files-changed", (event) =>
    callback(event.payload),
  );
}

export function onCollectionTasksChanged(callback: () => void) {
  return listen("collection-tasks-changed", callback);
}

export interface OverlayHotkeyVisiblePayload {
  compact: boolean;
}

/** F6 顯示時還原隱藏前的模式（完整 Overlay 或浮球），不展開浮球。 */
export function onOverlayHotkeyVisible(
  callback: (payload: OverlayHotkeyVisiblePayload) => void,
) {
  return listen<OverlayHotkeyVisiblePayload>("overlay-hotkey-visible", (event) =>
    callback(event.payload),
  );
}

export function onOverlayHotkeyStatusChanged(
  callback: (status: OverlayHotkeyStatus) => void,
) {
  return listen<OverlayHotkeyStatus>("overlay-hotkey-status-changed", (event) =>
    callback(event.payload),
  );
}

/** 退出 Overlay 進程（頂欄 ×）；無需依賴 window.close 事件。 */
export function quitOverlayApplication() {
  return invoke<void>("quit_application");
}

export function startOverlayResizeDragging() {
  return getCurrentWindow().startResizeDragging("SouthEast");
}

export function startOverlayDragging() {
  return getCurrentWindow().startDragging();
}

export function onOverlayWindowResized(callback: () => void) {
  return getCurrentWindow().onResized(callback);
}

export async function moveWindowToFloatingBall(
  anchorClientX: number,
  anchorClientY: number,
  ballSize: number,
): Promise<MinimizeToBallResult> {
  const appWindow = getCurrentWindow();
  await persistOverlayWindowState();
  const [position, size, scaleFactor] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
  ]);
  const anchorScreenX = position.x + anchorClientX * scaleFactor;
  const anchorScreenY = position.y + anchorClientY * scaleFactor;

  await setCompactWindowMode(true);
  const ballPhysical = logicalToPhysical(ballSize, scaleFactor);
  await appWindow.setSize(new LogicalSize(ballSize, ballSize));
  await appWindow.setPosition(
    new PhysicalPosition(
      Math.round(anchorScreenX - ballPhysical / 2),
      Math.round(anchorScreenY - ballPhysical / 2),
    ),
  );

  const ballPosition = await appWindow.outerPosition();
  const ballOuterSize = await appWindow.outerSize();
  const anchorOffset = {
    x: anchorScreenX - position.x,
    y: anchorScreenY - position.y,
  };

  await saveCompactSession(
    {
      x: ballPosition.x,
      y: ballPosition.y,
      width: ballOuterSize.width,
      height: ballOuterSize.height,
    },
    anchorOffset,
  );

  return {
    frame: { position, size },
    anchorOffset,
  };
}

export async function readWindowFrame(): Promise<WindowFrameState> {
  const appWindow = getCurrentWindow();
  const [position, size] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
  ]);

  return { position, size };
}

export async function restoreWindowFrameFromBallAnchor(
  savedFrame: WindowFrameState,
  anchorOffset: FloatingBallAnchorOffset,
  ballSize: number,
) {
  await setCompactWindowMode(false);
  const appWindow = getCurrentWindow();
  const ballPosition = await appWindow.outerPosition();
  const overlayPosition = new PhysicalPosition(
    Math.round(ballPosition.x + ballSize / 2 - anchorOffset.x),
    Math.round(ballPosition.y + ballSize / 2 - anchorOffset.y),
  );

  await appWindow.setSize(savedFrame.size);
  await appWindow.setPosition(overlayPosition);
  await persistOverlayWindowState();
  await clearCompactSession();

  return {
    ballPosition,
    overlayPosition,
  };
}

export async function getMonitorWorkArea(): Promise<WorkAreaRect> {
  const monitor = await currentMonitor();
  if (!monitor) {
    return { x: 0, y: 0, width: 1920, height: 1080 };
  }

  return {
    x: monitor.workArea.position.x,
    y: monitor.workArea.position.y,
    width: monitor.workArea.size.width,
    height: monitor.workArea.size.height,
  };
}

export async function getFloatingBallScreenRect(
  ballSize: number,
  activeHintPlacement: FloatingHintPlacement | null = null,
): Promise<ScreenRect> {
  const appWindow = getCurrentWindow();
  const [position, size, scaleFactor] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
  ]);

  const ballPhysical = logicalToPhysical(ballSize, scaleFactor);
  const placement =
    size.width <= ballPhysical + 4 && size.height <= ballPhysical + 4
      ? "compact"
      : (activeHintPlacement ?? DEFAULT_FLOATING_HINT_PLACEMENT);

  return getBallScreenRect(
    position.x,
    position.y,
    size.width,
    size.height,
    placement === "compact" ? size.width : ballPhysical,
    placement,
  );
}

export async function getCompactBallScreenRect(
  ballSize: number,
  placement: FloatingHintPlacement | "compact" = "compact",
): Promise<ScreenRect> {
  const appWindow = getCurrentWindow();
  const [position, size] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
  ]);

  return getBallScreenRect(
    position.x,
    position.y,
    size.width,
    size.height,
    ballSize,
    placement,
  );
}

export async function expandFloatingBallForHint(
  toastWidth: number,
  toastHeight: number,
  placement: FloatingHintPlacement,
  ballSize: number,
  activeHintPlacement: FloatingHintPlacement | null = null,
) {
  const ballRect = await getFloatingBallScreenRect(ballSize, activeHintPlacement);
  await applyOverlayWindowLayout({
    mode: "compact-hint",
    reason: "compact-area-hint",
    compactHint: {
      toastLogicalWidth: toastWidth,
      toastLogicalHeight: toastHeight,
      placement,
      ballSizeLogical: ballSize,
      ballScreenRect: ballRect,
    },
  });
}

export async function collapseFloatingBallFrame(
  ballSize: number,
  hintPlacement: FloatingHintPlacement,
) {
  const appWindow = getCurrentWindow();
  const [position, size, scaleFactor] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
  ]);

  const ballPhysical = logicalToPhysical(ballSize, scaleFactor);
  if (size.width <= ballPhysical + 4 && size.height <= ballPhysical + 4) {
    return;
  }

  const ballRect = getBallScreenRect(
    position.x,
    position.y,
    size.width,
    size.height,
    ballPhysical,
    hintPlacement,
  );
  const frame = computeCompactBallFrame(ballRect, ballPhysical);

  await applyOverlayWindowLayout({
    mode: "compact-ball",
    reason: "collapse-hint",
  });
  await appWindow.setPosition(
    new PhysicalPosition(Math.round(frame.x), Math.round(frame.y)),
  );
}
