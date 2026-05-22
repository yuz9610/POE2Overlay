import { useEffect, useRef } from "react";
import type { ClientLogEvent, ProcessStats, WatcherStatus } from "../types";

interface DevPanelProps {
  clientLines: ClientLogEvent[];
  overlayLogLines: string[];
  processStats: ProcessStats | null;
  watcherStatus: WatcherStatus;
}

function useTailScroll<T>(items: T[]) {
  const ref = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    element.scrollTop = element.scrollHeight;
  }, [items]);

  return ref;
}

export function DevPanel({
  clientLines,
  overlayLogLines,
  processStats,
  watcherStatus,
}: DevPanelProps) {
  const clientLogRef = useTailScroll(clientLines);
  const overlayLogRef = useTailScroll(overlayLogLines);

  return (
    <section className="dev-panel overlay-card">
      <div className="dev-panel__header">
        <span>Dev</span>
        <span className="dev-panel__meta">
          {processStats
            ? `CPU ${processStats.cpuPercent.toFixed(1)}% / ${processStats.memoryMb.toFixed(1)} MB`
            : "-"}
          {" / "}
          {watcherStatus.message}
        </span>
      </div>
      <div className="dev-panel__logs">
        <div className="dev-panel__log-pane">
          <div className="dev-panel__log-title">Client.txt</div>
          <pre className="dev-panel__log" ref={clientLogRef}>
            {clientLines.length
              ? clientLines.map((entry) => entry.line).join("\n")
              : "尚未讀取到新的 Client.txt 內容。切換區域或等待日誌更新後會顯示在這裡。"}
          </pre>
        </div>
        <div className="dev-panel__log-pane">
          <div className="dev-panel__log-title">Overlay</div>
          <pre className="dev-panel__log" ref={overlayLogRef}>
            {overlayLogLines.length
              ? overlayLogLines.join("\n")
              : "Overlay 診斷訊息會顯示在這裡（浮球、還原、換區 hint 等）。"}
          </pre>
        </div>
      </div>
    </section>
  );
}
