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
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";
import { applyOverlayWindowLayout } from "../app/overlayWindowLayout/apply";
import { cancelScheduledOverlayLayout } from "../app/overlayWindowLayout/schedule";
import { logicalToPhysical } from "../app/overlayWindowLayout/coordinates";
import {
  OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
  OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
} from "../app/overlayWindowLayout/constants";
import {
  applyCompactBallWindowSize,
  isBallOuterSize,
  restoreOverlayWindowSizeConstraints,
} from "../app/compactBallWindow";
import {
  isCompactModeActive,
  setCompactModeActive,
} from "../app/compactWindowMode";
import { appLog, traceOverlayWindowSnapshot } from "../shared/appLog";
import type { FloatingHintPlacement } from "../app/floatingHintLayout";
import {
  computeCompactBallFrame,
  clampFrameToWorkArea,
  DEFAULT_FLOATING_HINT_PLACEMENT,
  getBallScreenRect,
  type ScreenRect,
  type WorkAreaRect,
} from "../app/floatingHintLayout";
import type {
  AreaCatalogDevEditRequest,
  AreaEvent,
  AppSettings,
  AreasCatalogSummary,
  BdManagerSettings,
  CatalogDevSettings,
  CatalogDiffReport,
  CatalogDiffStatus,
  CatalogDevBrowseDetail,
  CatalogDevBrowseDetailRequest,
  CatalogDevBrowseRequest,
  CatalogDevBrowseSummary,
  CatalogFetchManifest,
  ClearPoe2dbStagingRequest,
  CatalogFetchRun,
  CatalogFetchEventsFile,
  CatalogFetchStagingDomainSummary,
  CatalogFetchStatus,
  CatalogImportReport,
  CatalogImportStatus,
  CatalogNormalizedDomainSummary,
  CatalogProcessStatus,
  PatchNormalizedLocalizedRequest,
  PatchNormalizedLocalizedResult,
  CatalogValidationSummary,
  StartCatalogDiffRequest,
  StartCatalogFetchRequest,
  StartCatalogImportRequest,
  StartCatalogProcessRequest,
  BuildGearPlan,
  BuildInfo,
  BuildDraft,
  BuildDraftConversionResult,
  BuildDraftPublishResult,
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
  ImportBuildResult,
  WatcherStatus,
  WindowState,
} from "../types";
import type { GemData } from "../utils/gemIndex";

export interface EquipmentRecommendation {
  baseNames: string[];
  /** Localized slot label derived from the first resolvable `baseRef` (e.g. `弓`). */
  slotLabel: string | null;
  /** Catalog group derived from the first resolvable `baseRef` (e.g. `雙手武器`). */
  group: string | null;
  /** Catalog category derived from the first resolvable `baseRef` (e.g. `弓`). */
  category: string | null;
  affixes: {
    modFamily: string;
    tierLabel?: string | null;
  }[];
  /** Affix tier that replaces base progression for this gear plan, when configured. */
  upgradeAffix?: {
    modFamily: string;
    generationType: string;
    sourceType?: string | null;
    template?: string | null;
    tierLabel?: string | null;
  } | null;
  /** `baseRefs` slugs that could not be resolved against the catalog. */
  missingBaseRefs: string[];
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
  setCompactModeActive(compact);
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

export function loadBdManagerSettings() {
  return invoke<BdManagerSettings>("load_bd_manager_settings");
}

export function saveBdManagerSettings(settings: BdManagerSettings) {
  return invoke("save_bd_manager_settings", { settings });
}

export function loadCatalogDevSettings() {
  return invoke<CatalogDevSettings>("load_catalog_dev_settings");
}

export function saveCatalogDevSettings(settings: CatalogDevSettings) {
  return invoke("save_catalog_dev_settings", { settings });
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

export function pickClientTxtPath() {
  return invoke<string | null>("pick_client_txt_path");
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

export function listBuildDrafts() {
  return invoke<string[]>("list_build_drafts");
}

export function loadBuildDraft(buildFile: string) {
  return invoke<BuildDraft>("load_build_draft", { buildFile });
}

export function saveBuildDraft(buildFile: string, draft: BuildDraft) {
  return invoke<void>("save_build_draft", { buildFile, draft });
}

export function importBuildJson(rawJson: string) {
  return invoke<ImportBuildResult>("import_build_json", { rawJson });
}

export function pickAndImportBuildJson() {
  return invoke<ImportBuildResult | null>("pick_and_import_build_json");
}

export function convertBuildDraft(buildFile: string) {
  return invoke<BuildDraftConversionResult>("convert_build_draft", {
    buildFile,
  });
}

export function publishConvertedBuild(buildFile: string, build: BuildInfo) {
  return invoke<BuildDraftPublishResult>("publish_converted_build", {
    buildFile,
    build,
  });
}

export function loadCatalogDevBrowseSummary(request: CatalogDevBrowseRequest) {
  return invokeWithTimeout<CatalogDevBrowseSummary>(
    "load_catalog_dev_browse_summary",
    { request },
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadCatalogDevBrowseDetail(request: CatalogDevBrowseDetailRequest) {
  return invokeWithTimeout<CatalogDevBrowseDetail>(
    "load_catalog_dev_browse_detail",
    { request },
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function loadAreasCatalogSummary() {
  return invokeWithTimeout<AreasCatalogSummary>(
    "load_areas_catalog_summary",
    undefined,
    CATALOG_INVOKE_TIMEOUT_MS,
  );
}

export function getCatalogFetchStatus() {
  return invoke<CatalogFetchStatus>("get_catalog_fetch_status");
}

export function getCatalogFetchManifest() {
  return invoke<CatalogFetchManifest | null>("get_catalog_fetch_manifest");
}

export function listPoe2dbStagingDomains() {
  return invoke<CatalogFetchStagingDomainSummary[]>("list_poe2db_staging_domains");
}

export function startCatalogFetch(request: StartCatalogFetchRequest) {
  return invoke<CatalogFetchStatus>("start_catalog_fetch", { request });
}

export function stopCatalogFetch() {
  return invoke<CatalogFetchStatus>("stop_catalog_fetch");
}

export function clearPoe2dbStaging(request?: ClearPoe2dbStagingRequest) {
  return invoke<CatalogFetchStatus>("clear_poe2db_staging", { request });
}
export function getCatalogFetchRun() {
  return invoke<CatalogFetchRun | null>("get_catalog_fetch_run");
}

export function getCatalogFetchEvents() {
  return invoke<CatalogFetchEventsFile>("get_catalog_fetch_events");
}


export function patchNormalizedLocalized(request: PatchNormalizedLocalizedRequest) {
  return invoke<PatchNormalizedLocalizedResult>("patch_normalized_localized", { request });
}

export function clearPoe2dbNormalized() {
  return invoke<CatalogProcessStatus>("clear_poe2db_normalized");
}

export function clearPoe2dbDiff() {
  return invoke<CatalogDiffStatus>("clear_poe2db_diff");
}

export function clearPoe2dbImport() {
  return invoke<CatalogImportStatus>("clear_poe2db_import");
}


export function getCatalogProcessStatus() {
  return invoke<CatalogProcessStatus>("get_catalog_process_status");
}

export function getCatalogValidationSummary() {
  return invoke<CatalogValidationSummary | null>("get_catalog_validation_summary");
}

export function listPoe2dbNormalizedDomains() {
  return invoke<CatalogNormalizedDomainSummary[]>("list_poe2db_normalized_domains");
}

export function startCatalogProcess(request: StartCatalogProcessRequest) {
  return invoke<CatalogProcessStatus>("start_catalog_process", { request });
}

export function getCatalogDiffStatus() {
  return invoke<CatalogDiffStatus>("get_catalog_diff_status");
}

export function getCatalogDiffReport() {
  return invoke<CatalogDiffReport | null>("get_catalog_diff_report");
}

export function startCatalogDiff(request: StartCatalogDiffRequest) {
  return invoke<CatalogDiffStatus>("start_catalog_diff", { request });
}

export function getCatalogImportStatus() {
  return invoke<CatalogImportStatus>("get_catalog_import_status");
}

export function getCatalogImportReport() {
  return invoke<CatalogImportReport | null>("get_catalog_import_report");
}

export function startCatalogImport(request: StartCatalogImportRequest) {
  return invoke<CatalogImportStatus>("start_catalog_import", { request });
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

export function saveAreaCatalogDevEdit(request: AreaCatalogDevEditRequest) {
  return invoke<AreaEvent>("save_area_catalog_dev_edit", { request });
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

export interface LocaleChangedPayload {
  locale: string;
}

/** AppSettings.locale changed and Rust loader was re-seeded; frontends should
 * refresh any catalog-derived views (area card / build card / catalog summary). */
export function onLocaleChanged(callback: (payload: LocaleChangedPayload) => void) {
  return listen<LocaleChangedPayload>("locale-changed", (event) =>
    callback(event.payload),
  );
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
  appLog.info("overlay-ui-compact","minimize.begin", {
    anchorClientX,
    anchorClientY,
    ballSizeLogical: ballSize,
  });

  let enteredCompact = false;
  try {
    await persistOverlayWindowState();
  const [position, size, scaleFactor, workArea] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
    getMonitorWorkArea(),
  ]);
  const anchorScreenX = position.x + anchorClientX * scaleFactor;
  const anchorScreenY = position.y + anchorClientY * scaleFactor;

  appLog.debug("overlay-ui-compact","minimize.pre-shrink", {
    overlayFrame: {
      x: position.x,
      y: position.y,
      w: size.width,
      h: size.height,
    },
    scaleFactor,
    workArea,
    anchorScreen: { x: anchorScreenX, y: anchorScreenY },
  });

    if (
      isCompactModeActive() &&
      !isBallOuterSize(size.width, size.height, ballSize, scaleFactor)
    ) {
      appLog.debug("overlay-ui-compact","minimize.reset-stale-compact", {
        outer: { w: size.width, h: size.height },
      });
      await setCompactWindowMode(false);
    }

    await setCompactWindowMode(true);
    enteredCompact = true;
    cancelScheduledOverlayLayout();
  const ballPhysical = logicalToPhysical(ballSize, scaleFactor);
  const ballOuterSize = await applyCompactBallWindowSize(ballSize);
  const intendedBallFrame = {
    x: Math.round(anchorScreenX - ballPhysical / 2),
    y: Math.round(anchorScreenY - ballPhysical / 2),
    width: ballOuterSize.width,
    height: ballOuterSize.height,
  };
  const ballFrame = clampFrameToWorkArea(intendedBallFrame, workArea);
  appLog.debug("overlay-ui-compact","minimize.ball-frame", {
    intended: intendedBallFrame,
    clamped: ballFrame,
    shifted:
      ballFrame.x !== intendedBallFrame.x ||
      ballFrame.y !== intendedBallFrame.y,
  });
  await appWindow.setPosition(
    new PhysicalPosition(ballFrame.x, ballFrame.y),
  );

  const ballPosition = await appWindow.outerPosition();
  const finalOuterSize = await appWindow.outerSize();
  const anchorOffset = {
    x: anchorScreenX - position.x,
    y: anchorScreenY - position.y,
  };

  appLog.debug("overlay-ui-compact","minimize.after-set", {
    ballFrame: {
      x: ballPosition.x,
      y: ballPosition.y,
      w: finalOuterSize.width,
      h: finalOuterSize.height,
    },
    anchorOffset,
    savedOverlayFrame: { x: position.x, y: position.y, w: size.width, h: size.height },
  });
  await traceOverlayWindowSnapshot("minimize.after-set");

  await saveCompactSession(
    {
      x: ballPosition.x,
      y: ballPosition.y,
      width: finalOuterSize.width,
      height: finalOuterSize.height,
    },
    anchorOffset,
  );

    return {
      frame: { position, size },
      anchorOffset,
    };
  } catch (error) {
    appLog.warn("overlay-ui-compact","minimize.failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    if (enteredCompact) {
      await setCompactWindowMode(false);
      cancelScheduledOverlayLayout();
    }
    throw error;
  }
}

export async function readWindowFrame(): Promise<WindowFrameState> {
  const appWindow = getCurrentWindow();
  const [position, size] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
  ]);

  return { position, size };
}

function resolveClampFrameDimensions(
  compact: boolean,
  outerWidth: number,
  outerHeight: number,
  scaleFactor: number,
  ballLogicalSize: number,
): { width: number; height: number; branch: string } {
  const compactActive = compact || isCompactModeActive();
  if (!compactActive) {
    return { width: outerWidth, height: outerHeight, branch: "overlay-actual" };
  }

  if (isBallOuterSize(outerWidth, outerHeight, ballLogicalSize, scaleFactor)) {
    return {
      width: outerWidth,
      height: outerHeight,
      branch: "compact-ball-actual",
    };
  }

  const ballPhys = logicalToPhysical(ballLogicalSize, scaleFactor);
  const overlayMinW = logicalToPhysical(
    OVERLAY_ABSOLUTE_MIN_LOGICAL_WIDTH,
    scaleFactor,
  );
  const overlayMinH = logicalToPhysical(
    OVERLAY_ABSOLUTE_MIN_LOGICAL_HEIGHT,
    scaleFactor,
  );

  if (outerWidth >= overlayMinW - 32 || outerHeight >= overlayMinH - 32) {
    return { width: ballPhys, height: ballPhys, branch: "compact-stale-overlay-as-ball" };
  }

  return { width: outerWidth, height: outerHeight, branch: "compact-hint-frame" };
}

/** After drag ends: nudge only when frame extends outside monitor work area. */
export async function nudgeOverlayWindowIntoWorkArea(
  compact: boolean,
  ballLogicalSize: number,
) {
  const compactActive = compact || isCompactModeActive();
  const appWindow = getCurrentWindow();
  let [position, outerSize, scaleFactor, workArea] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    appWindow.scaleFactor(),
    getMonitorWorkArea(),
  ]);

  if (
    compactActive &&
    !isBallOuterSize(outerSize.width, outerSize.height, ballLogicalSize, scaleFactor)
  ) {
    appLog.debug("overlay-ui-compact","nudge.shrink-stale-overlay", {
      outer: { w: outerSize.width, h: outerSize.height },
    });
    outerSize = await applyCompactBallWindowSize(ballLogicalSize);
    position = await appWindow.outerPosition();
    scaleFactor = await appWindow.scaleFactor();
  }

  const resolved = resolveClampFrameDimensions(
    compactActive,
    outerSize.width,
    outerSize.height,
    scaleFactor,
    ballLogicalSize,
  );
  const clamped = clampFrameToWorkArea(
    {
      x: position.x,
      y: position.y,
      width: resolved.width,
      height: resolved.height,
    },
    workArea,
  );

  appLog.debug("overlay-ui-compact","nudge.evaluate", {
    compact: compactActive,
    scaleFactor,
    workArea,
    outerFrame: {
      x: position.x,
      y: position.y,
      w: outerSize.width,
      h: outerSize.height,
    },
    clampBranch: resolved.branch,
    clampDimensions: { w: resolved.width, h: resolved.height },
    clampedPosition: { x: clamped.x, y: clamped.y },
    willMove: clamped.x !== position.x || clamped.y !== position.y,
  });

  if (clamped.x === position.x && clamped.y === position.y) {
    appLog.debug("overlay-ui-compact","nudge.noop", { reason: "already-in-bounds" });
    return false;
  }

  await appWindow.setPosition(new PhysicalPosition(clamped.x, clamped.y));
  await traceOverlayWindowSnapshot("nudge.after-set");
  appLog.debug("overlay-ui-compact","nudge.applied", {
    from: { x: position.x, y: position.y },
    to: { x: clamped.x, y: clamped.y },
  });
  return true;
}

export async function restoreWindowFrameFromBallAnchor(
  savedFrame: WindowFrameState,
  anchorOffset: FloatingBallAnchorOffset,
  _ballSize: number,
) {
  appLog.info("overlay-ui-compact","restore.begin", {
    savedFrame: {
      x: savedFrame.position.x,
      y: savedFrame.position.y,
      w: savedFrame.size.width,
      h: savedFrame.size.height,
    },
    anchorOffset,
  });
  await setCompactWindowMode(false);
  restoreOverlayWindowSizeConstraints();
  const appWindow = getCurrentWindow();
  const [ballPosition, ballOuterSize, workArea] = await Promise.all([
    appWindow.outerPosition(),
    appWindow.outerSize(),
    getMonitorWorkArea(),
  ]);
  const ballCenterX = ballPosition.x + ballOuterSize.width / 2;
  const ballCenterY = ballPosition.y + ballOuterSize.height / 2;
  const intended = {
    x: ballCenterX - anchorOffset.x,
    y: ballCenterY - anchorOffset.y,
    width: savedFrame.size.width,
    height: savedFrame.size.height,
  };
  const restored = clampFrameToWorkArea(intended, workArea);
  appLog.debug("overlay-ui-compact","restore.frame", {
    ballFrame: {
      x: ballPosition.x,
      y: ballPosition.y,
      w: ballOuterSize.width,
      h: ballOuterSize.height,
    },
    ballCenter: { x: ballCenterX, y: ballCenterY },
    workArea,
    intended,
    clamped: restored,
    shifted:
      restored.x !== intended.x || restored.y !== intended.y,
  });
  const overlayPosition = new PhysicalPosition(
    Math.round(restored.x),
    Math.round(restored.y),
  );

  await appWindow.setSize(savedFrame.size);
  await appWindow.setPosition(overlayPosition);
  await persistOverlayWindowState();
  await clearCompactSession();
  await traceOverlayWindowSnapshot("restore.after-set");

  return {
    ballPosition,
    overlayPosition,
  };
}

export async function getMonitorWorkArea(): Promise<WorkAreaRect> {
  const monitor = await currentMonitor();
  if (!monitor) {
    appLog.debug("overlay-ui-compact","work-area.fallback", { reason: "no-monitor" });
    return { x: 0, y: 0, width: 1920, height: 1080 };
  }

  const workArea = {
    x: monitor.workArea.position.x,
    y: monitor.workArea.position.y,
    width: monitor.workArea.size.width,
    height: monitor.workArea.size.height,
  };
  appLog.debug("overlay-ui-compact","work-area", {
    monitorName: monitor.name,
    monitorScale: monitor.scaleFactor,
    monitorSize: {
      w: monitor.size.width,
      h: monitor.size.height,
    },
    workArea,
  });
  return workArea;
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
  appLog.debug("overlay-ui-compact","expand-hint.begin", {
    toastWidth,
    toastHeight,
    placement,
    ballSize,
    activeHintPlacement,
    ballRect,
  });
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
  const workArea = await getMonitorWorkArea();
  const intended = computeCompactBallFrame(ballRect, ballPhysical);
  const frame = clampFrameToWorkArea(intended, workArea);
  appLog.debug("overlay-ui-compact","collapse-hint.ball-frame", {
    hintPlacement,
    intended,
    clamped: frame,
    ballRect,
  });

  await applyOverlayWindowLayout({
    mode: "compact-ball",
    reason: "collapse-hint",
  });
  await applyCompactBallWindowSize(ballSize);
  await appWindow.setPosition(
    new PhysicalPosition(Math.round(frame.x), Math.round(frame.y)),
  );
  await traceOverlayWindowSnapshot("collapse-hint.after-set");
}
