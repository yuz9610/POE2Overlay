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

/** Severity defaults per state. View consumers may override using {@link STALE_SEVERITY}. */
const STATE_SEVERITY: Record<WatcherDisplayState, WatcherDisplaySeverity> = {
  notConfigured: "error",
  pathInvalid: "error",
  stopped: "warning",
  retrying: "warning",
  running: "ok",
  waitingForEvent: "info",
};

const STALE_SEVERITY: WatcherDisplaySeverity = "info";

/**
 * Discriminated session-event summary; consumers translate the label via i18n
 * (`watcher.sessionLabel.area` / `watcher.sessionLabel.character`) so the
 * model stays language-agnostic for I030-08.
 */
export type SessionEventSummary =
  | {
      kind: "area";
      area: string;
      timestamp: string;
    }
  | {
      kind: "character";
      name: string;
      className: string;
      level: number;
      timestamp: string;
    };

export interface WatcherStatusViewModel {
  state: WatcherDisplayState;
  severity: WatcherDisplaySeverity;
  /** True when the watcher is listening but no new line was tailed within the
   * stale window; consumers should display the "stale" copy regardless of
   * `state`. */
  isStale: boolean;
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
      area: sessionAreaEvent.area,
      timestamp: sessionAreaEvent.timestamp,
    });
  }
  if (sessionCharacterEvent) {
    candidates.push({
      kind: "character",
      name: sessionCharacterEvent.name,
      className: sessionCharacterEvent.className,
      level: sessionCharacterEvent.level,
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

export function deriveWatcherStatusView(
  input: WatcherStatusViewInput,
): WatcherStatusViewModel {
  const clientLogFreshness = deriveClientLogFreshness(input);
  const state = applyClientLogFreshness(deriveDisplayState(input), input);
  const isStale = clientLogFreshness === "stale";
  return {
    state,
    severity: isStale ? STALE_SEVERITY : STATE_SEVERITY[state],
    isStale,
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
  /** Underlying watcher state used to look up i18n labels. When `isStale` is
   * true, consumers should display the stale copy instead of the per-state
   * label. */
  state: WatcherDisplayState;
  isStale: boolean;
  isActionRequired: boolean;
}

const HEALTH_LEVEL: Record<WatcherDisplayState, ClientTxtHealthLevel> = {
  running: "healthy",
  waitingForEvent: "idle",
  notConfigured: "problem",
  pathInvalid: "problem",
  stopped: "problem",
  retrying: "problem",
};

const HEALTH_ACTION_REQUIRED: Record<WatcherDisplayState, boolean> = {
  running: false,
  waitingForEvent: false,
  notConfigured: true,
  pathInvalid: true,
  stopped: true,
  retrying: true,
};

export function deriveClientTxtHealth(
  viewModel: WatcherStatusViewModel,
): ClientTxtHealthViewModel {
  if (viewModel.clientLogFreshness === "fresh") {
    return {
      level: "healthy",
      state: "running",
      isStale: false,
      isActionRequired: false,
    };
  }
  if (viewModel.clientLogFreshness === "stale") {
    return {
      level: "idle",
      state: viewModel.state,
      isStale: true,
      isActionRequired: false,
    };
  }
  const baseState =
    viewModel.state === "running" || viewModel.state === "waitingForEvent"
      ? "waitingForEvent"
      : viewModel.state;
  return {
    level: HEALTH_LEVEL[baseState],
    state: baseState,
    isStale: false,
    isActionRequired: HEALTH_ACTION_REQUIRED[baseState],
  };
}
