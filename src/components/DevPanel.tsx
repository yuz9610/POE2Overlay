import type { RefObject } from "react";
import type { ClientLogEvent, ProcessStats, WatcherStatus } from "../types";

interface DevPanelProps {
  clientLines: ClientLogEvent[];
  processStats: ProcessStats | null;
  watcherStatus: WatcherStatus;
  logRef: RefObject<HTMLPreElement | null>;
}

export function DevPanel({
  clientLines,
  processStats,
  watcherStatus,
  logRef,
}: DevPanelProps) {
  return (
    <section className="dev-panel">
      <div className="dev-panel__header">
        <span>Dev Client.txt</span>
        <span className="dev-panel__meta">
          {processStats
            ? `CPU ${processStats.cpuPercent.toFixed(1)}% / ${processStats.memoryMb.toFixed(1)} MB`
            : "-"}
          {" / "}
          {watcherStatus.message}
        </span>
      </div>
      <pre className="dev-panel__log" ref={logRef}>
        {clientLines.length
          ? clientLines.map((entry) => entry.line).join("\n")
          : "尚未讀取到新的 Client.txt 內容。切換區域或等待日誌更新後會顯示在這裡。"}
      </pre>
    </section>
  );
}
