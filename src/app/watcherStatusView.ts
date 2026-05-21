import type { AreaEvent, CharacterInfo, WatcherStatus } from "../types";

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
}

export interface WatcherStatusViewInput {
  clientTxtPath: string;
  watcherStartError: string | null;
  watcherStatus: WatcherStatus;
  sessionAreaEvent: AreaEvent | null;
  sessionCharacterEvent: CharacterInfo | null;
}

const DISPLAY_META: Record<
  WatcherDisplayState,
  { label: string; severity: WatcherDisplaySeverity; suggestedAction: string }
> = {
  notConfigured: {
    label: "尚未設定 Client.txt",
    severity: "error",
    suggestedAction:
      "使用自動偵測或手動選擇 Path of Exile 2 的 Client.txt。",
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
    label: "監聽中，等待遊戲事件",
    severity: "info",
    suggestedAction:
      "切換區域、登入角色，或確認遊戲已開啟寫入日誌。",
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
  if (input.watcherStatus.state === "stopped") {
    return "stopped";
  }
  if (input.watcherStatus.state === "running") {
    return hasSessionEvent(input.sessionAreaEvent, input.sessionCharacterEvent)
      ? "running"
      : "waitingForEvent";
  }
  return "stopped";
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
  const state = deriveDisplayState(input);
  const meta = DISPLAY_META[state];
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
  };
}

export function formatSessionEventTime(timestamp: string): string {
  const parsed = Date.parse(timestamp);
  if (Number.isNaN(parsed)) {
    return timestamp;
  }
  return new Date(parsed).toLocaleString();
}
