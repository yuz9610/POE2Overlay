import { invoke } from "@tauri-apps/api/core";
import {
  CATALOG_INVOKE_TIMEOUT_MS,
  GEM_DATA_INVOKE_TIMEOUT_MS,
  invokeWithTimeout,
} from "./invokeTimeout";
import { listen } from "@tauri-apps/api/event";
import {
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";
import type {
  AreaEvent,
  AppSettings,
  BuildGearPlan,
  BuildInfo,
  CharacterInfo,
  ClientLogEvent,
  ClientTxtActivity,
  DismissedReminders,
  FlaskReminderConfig,
  GemReminderConfig,
  CollectionTaskItem,
  OverlayHotkeyStatus,
  ProcessStats,
  ProfilesState,
  WatcherStatus,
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

export function onOverlayHotkeyShow(callback: () => void) {
  return listen("overlay-hotkey-show", callback);
}

export function onOverlayHotkeyStatusChanged(
  callback: (status: OverlayHotkeyStatus) => void,
) {
  return listen<OverlayHotkeyStatus>("overlay-hotkey-status-changed", (event) =>
    callback(event.payload),
  );
}

export function hideOverlayWindow() {
  return getCurrentWindow().hide();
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
  clientX: number,
  clientY: number,
  ballSize: number,
): Promise<WindowFrameState> {
  const appWindow = getCurrentWindow();
  const [position, size, scaleFactor] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
  ]);
  const clickX = position.x + clientX * scaleFactor;
  const clickY = position.y + clientY * scaleFactor;

  await appWindow.setSize(new PhysicalSize(ballSize, ballSize));
  await appWindow.setPosition(
    new PhysicalPosition(
      Math.round(clickX - ballSize / 2),
      Math.round(clickY - ballSize / 2),
    ),
  );

  return { position, size };
}

export async function restoreWindowFrame(frame: WindowFrameState) {
  const appWindow = getCurrentWindow();
  await appWindow.setSize(frame.size);
  await appWindow.setPosition(frame.position);
}
