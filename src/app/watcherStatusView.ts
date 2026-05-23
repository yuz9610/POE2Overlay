import type { AreaEvent, CharacterInfo, WatcherStatus } from "../types";

/** Watcher is listening but no newly tailed Client.txt line for this long → yellow. */
export const CLIENT_TXT_LOG_STALE_MS = 60_000;

export type ClientLogFreshness = "none" | "fresh" | "stale";

export type WatcherDisplayState =
  | "notConfigured"
  | "pathInvalid"
  | "stopped"
  | "retrying"
  | "running"
  | "waitingForEvent";

export type WatcherDisplaySeverity = "error" | "warning" | "info" | "ok";

export interface SessionEventSummary {
  kind: "area" | "character";
  label: string;
  timestamp: string;
}

export interface WatcherStatusViewModel {
  state: WatcherDisplayState;
  label: string;
  severity: WatcherDisplaySeverity;
  suggestedAction: string;
  detailMessage: string | null;
  lastSessionEvent: SessionEventSummary | null;
  clientLogFreshness: ClientLogFreshness;
}

export interface WatcherStatusViewInput {
  clientTxtPath: string;
  watcherStartError: string | null;
  watcherStatus: WatcherStatus;
  sessionAreaEvent: AreaEvent | null;
  sessionCharacterEvent: CharacterInfo | null;
  /** Ms of the most recent newly tailed Client.txt line (any content). */
  lastClientLogAtMs: number | null;
  /** Wall-clock ms; tick periodically in useOverlayData for staleness. */
  nowMs: number;
}

const DISPLAY_META: Record<
  WatcherDisplayState,
  { label: string; severity: WatcherDisplaySeverity; suggestedAction: string }
> = {
  notConfigured: {
    label: "尚未設定 Client.txt",
    severity: "error",
    suggestedAction:
      "使用自動偵測、瀏覽或手動填寫 Path of Exile 2 的 Client.txt 路徑。",
  },
  pathInvalid: {
    label: "Client.txt 路徑無效",
    severity: "error",
    suggestedAction:
      "確認路徑指向實際的 Client.txt，並確認檔案可讀。",
  },
  stopped: {
    label: "監聽未啟動",
    severity: "warning",
    suggestedAction: "儲存設定以重新啟動監聽；若剛關閉 overlay，重新開啟即可。",
  },
  retrying: {
    label: "讀取中斷，正在重試",
    severity: "warning",
    suggestedAction:
      "確認遊戲或同步工具沒有鎖住檔案；通常可等待自動恢復。",
  },
  running: {
    label: "監聽中",
    severity: "ok",
    suggestedAction: "無需操作。",
  },
  waitingForEvent: {
    label: "監聽中，等待遊戲日誌",
    severity: "info",
    suggestedAction:
      "確認遊戲已開啟「寫入日誌文件」，或進行會寫入 Client.txt 的操作。",
  },
};

function hasSessionEvent(
  sessionAreaEvent: AreaEvent | null,
  sessionCharacterEvent: CharacterInfo | null,
): boolean {
  return sessionAreaEvent !== null || sessionCharacterEvent !== null;
}

function pickLastSessionEvent(
  sessionAreaEvent: AreaEvent | null,
  sessionCharacterEvent: CharacterInfo | null,
): SessionEventSummary | null {
  const candidates: SessionEventSummary[] = [];
  if (sessionAreaEvent) {
    candidates.push({
      kind: "area",
      label: `區域：${sessionAreaEvent.area}`,
      timestamp: sessionAreaEvent.timestamp,
    });
  }
  if (sessionCharacterEvent) {
    candidates.push({
      kind: "character",
      label: `角色：${sessionCharacterEvent.name}（${sessionCharacterEvent.className} Lv ${sessionCharacterEvent.level}）`,
      timestamp: sessionCharacterEvent.timestamp,
    });
  }
  if (candidates.length === 0) {
    return null;
  }
  return candidates.reduce((latest, current) =>
    Date.parse(current.timestamp) >= Date.parse(latest.timestamp)
      ? current
      : latest,
  );
}

function isWatcherActivelyListening(input: WatcherStatusViewInput): boolean {
  if (!input.clientTxtPath.trim() || input.watcherStartError) {
    return false;
  }
  if (input.watcherStatus.state === "retrying") {
    return false;
  }
  if (input.watcherStatus.state === "running") {
    return true;
  }
  return (
    input.watcherStatus.state === "stopped" &&
    hasSessionEvent(input.sessionAreaEvent, input.sessionCharacterEvent)
  );
}

function isClientLogFresh(
  lastClientLogAtMs: number | null,
  nowMs: number,
): boolean {
  if (lastClientLogAtMs === null) {
    return false;
  }
  return nowMs - lastClientLogAtMs < CLIENT_TXT_LOG_STALE_MS;
}

function isClientLogStale(
  lastClientLogAtMs: number | null,
  nowMs: number,
): boolean {
  if (lastClientLogAtMs === null) {
    return false;
  }
  return nowMs - lastClientLogAtMs >= CLIENT_TXT_LOG_STALE_MS;
}

function deriveClientLogFreshness(
  input: WatcherStatusViewInput,
): ClientLogFreshness {
  if (!isWatcherActivelyListening(input)) {
    return "none";
  }
  if (isClientLogFresh(input.lastClientLogAtMs, input.nowMs)) {
    return "fresh";
  }
  if (isClientLogStale(input.lastClientLogAtMs, input.nowMs)) {
    return "stale";
  }
  return "none";
}

function deriveDisplayState(input: WatcherStatusViewInput): WatcherDisplayState {
  if (!input.clientTxtPath.trim()) {
    return "notConfigured";
  }
  if (input.watcherStartError) {
    return "pathInvalid";
  }
  if (input.watcherStatus.state === "retrying") {
    return "retrying";
  }
  const hasEvents = hasSessionEvent(
    input.sessionAreaEvent,
    input.sessionCharacterEvent,
  );
  if (input.watcherStatus.state === "running") {
    return hasEvents ? "running" : "waitingForEvent";
  }
  // Status event can be missed before the frontend listener registers; live
  // session events mean the tail loop is actively parsing Client.txt.
  if (input.watcherStatus.state === "stopped" && hasEvents) {
    return "running";
  }
  if (input.watcherStatus.state === "stopped") {
    return "stopped";
  }
  return "stopped";
}

function applyClientLogFreshness(
  state: WatcherDisplayState,
  input: WatcherStatusViewInput,
): WatcherDisplayState {
  if (!isWatcherActivelyListening(input)) {
    return state;
  }
  if (isClientLogFresh(input.lastClientLogAtMs, input.nowMs)) {
    return "running";
  }
  // Cold-start area/character events must not keep "running" without fresh tailed logs.
  if (state === "running" || state === "waitingForEvent") {
    return "waitingForEvent";
  }
  return state;
}

function deriveDetailMessage(
  state: WatcherDisplayState,
  input: WatcherStatusViewInput,
): string | null {
  if (state === "pathInvalid") {
    return input.watcherStartError;
  }
  const message = input.watcherStatus.message.trim();
  if (!message || message === "stopped" || message === "running") {
    return null;
  }
  return message;
}

const STALE_WAITING_META = {
  label: "超過 1 分鐘未讀到新日誌",
  severity: "info" as WatcherDisplaySeverity,
  suggestedAction:
    "確認遊戲已開啟「寫入日誌文件」，或進行會寫入 Client.txt 的操作。",
};

export function deriveWatcherStatusView(
  input: WatcherStatusViewInput,
): WatcherStatusViewModel {
  const clientLogFreshness = deriveClientLogFreshness(input);
  const state = applyClientLogFreshness(deriveDisplayState(input), input);
  const meta =
    clientLogFreshness === "stale" ? STALE_WAITING_META : DISPLAY_META[state];
  return {
    state,
    label: meta.label,
    severity: meta.severity,
    suggestedAction: meta.suggestedAction,
    detailMessage: deriveDetailMessage(state, input),
    lastSessionEvent: pickLastSessionEvent(
      input.sessionAreaEvent,
      input.sessionCharacterEvent,
    ),
    clientLogFreshness,
  };
}

export function formatSessionEventTime(timestamp: string): string {
  const parsed = Date.parse(timestamp);
  if (Number.isNaN(parsed)) {
    return timestamp;
  }
  return new Date(parsed).toLocaleString();
}

export type ClientTxtHealthLevel = "healthy" | "idle" | "problem";

export interface ClientTxtHealthViewModel {
  level: ClientTxtHealthLevel;
  label: string;
  suggestedAction: string;
  isActionRequired: boolean;
}

const HEALTH_META: Record<
  WatcherDisplayState,
  Pick<ClientTxtHealthViewModel, "level" | "label" | "suggestedAction" | "isActionRequired">
> = {
  running: {
    level: "healthy",
    label: "Client.txt 正常",
    suggestedAction: "無需操作。",
    isActionRequired: false,
  },
  waitingForEvent: {
    level: "idle",
    label: "等待遊戲日誌",
    suggestedAction:
      "確認遊戲已開啟「寫入日誌文件」，或進行會寫入 Client.txt 的操作。",
    isActionRequired: false,
  },
  notConfigured: {
    level: "problem",
    label: "尚未設定 Client.txt",
    suggestedAction: "使用自動偵測、瀏覽或手動填寫 Path of Exile 2 的 Client.txt 路徑。",
    isActionRequired: true,
  },
  pathInvalid: {
    level: "problem",
    label: "Client.txt 路徑無效",
    suggestedAction: "確認路徑指向實際的 Client.txt，並確認檔案可讀。",
    isActionRequired: true,
  },
  stopped: {
    level: "problem",
    label: "連線未啟動",
    suggestedAction: "儲存設定以重新啟動；若剛關閉 overlay，重新開啟即可。",
    isActionRequired: true,
  },
  retrying: {
    level: "problem",
    label: "讀取中斷，正在重試",
    suggestedAction: "確認遊戲或同步工具沒有鎖住檔案；通常可等待自動恢復。",
    isActionRequired: true,
  },
};

const STALE_HEALTH: ClientTxtHealthViewModel = {
  level: "idle",
  label: "超過 1 分鐘未讀到新日誌",
  suggestedAction:
    "確認遊戲已開啟「寫入日誌文件」，或進行會寫入 Client.txt 的操作。",
  isActionRequired: false,
};

export function deriveClientTxtHealth(
  viewModel: WatcherStatusViewModel,
): ClientTxtHealthViewModel {
  if (viewModel.clientLogFreshness === "fresh") {
    return HEALTH_META.running;
  }
  if (viewModel.clientLogFreshness === "stale") {
    return STALE_HEALTH;
  }
  if (
    viewModel.state === "running" ||
    viewModel.state === "waitingForEvent"
  ) {
    return HEALTH_META.waitingForEvent;
  }
  return HEALTH_META[viewModel.state];
}
