import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
  const clientLogRef = useTailScroll(clientLines);
  const overlayLogRef = useTailScroll(overlayLogLines);

  return (
    <section className="dev-panel overlay-card">
      <div className="dev-panel__header">
        <span>{t("dev.title")}</span>
        <span className="dev-panel__meta">
          {processStats
            ? t("dev.metaCpuMem", {
                cpu: processStats.cpuPercent.toFixed(1),
                memMb: processStats.memoryMb.toFixed(1),
              })
            : t("dev.metaPlaceholder")}
          {" / "}
          {watcherStatus.message}
        </span>
      </div>
      <div className="dev-panel__logs">
        <div className="dev-panel__log-pane">
          <div className="dev-panel__log-title">{t("dev.clientLogTitle")}</div>
          <pre className="dev-panel__log" ref={clientLogRef}>
            {clientLines.length
              ? clientLines.map((entry) => entry.line).join("\n")
              : t("dev.clientLogEmpty")}
          </pre>
        </div>
        <div className="dev-panel__log-pane">
          <div className="dev-panel__log-title">{t("dev.overlayLogTitle")}</div>
          <pre className="dev-panel__log" ref={overlayLogRef}>
            {overlayLogLines.length
              ? overlayLogLines.join("\n")
              : t("dev.overlayLogEmpty")}
          </pre>
        </div>
      </div>
    </section>
  );
}
