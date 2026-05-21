import type {
  ClientTxtHealthViewModel,
  WatcherStatusViewModel,
} from "../app/watcherStatusView";

interface Props {
  health: ClientTxtHealthViewModel;
  viewModel: WatcherStatusViewModel;
  draftClientTxtPath: string;
  savedClientTxtPath: string;
}

export function WatcherStatusSection({
  health,
  viewModel,
  draftClientTxtPath,
  savedClientTxtPath,
}: Props) {
  const pathDirty = draftClientTxtPath !== savedClientTxtPath;

  return (
    <section
      className={`watcher-status watcher-status--${health.level}`}
      aria-live="polite"
    >
      <div className="watcher-status__header">
        <span className="watcher-status__title">Client.txt 連線狀態</span>
        <span className="watcher-status__badge">{health.label}</span>
      </div>

      {health.level === "healthy" ? (
        <p className="watcher-status__summary">Client.txt 已連線且正常讀取。</p>
      ) : (
        <>
          <p className="watcher-status__action">{health.suggestedAction}</p>
          {health.level === "problem" && viewModel.detailMessage && (
            <p className="watcher-status__detail">{viewModel.detailMessage}</p>
          )}
          {pathDirty && (
            <p className="watcher-status__draft-hint">
              路徑已修改，儲存設定後才會重新啟動連線。
            </p>
          )}
          {health.level === "idle" &&
            viewModel.clientLogFreshness === "stale" &&
            viewModel.lastSessionEvent && (
              <p className="watcher-status__event">
                最近事件：{viewModel.lastSessionEvent.label}
              </p>
            )}
          {health.level === "idle" &&
            viewModel.clientLogFreshness === "none" && (
              <p className="watcher-status__event-empty">
                本次啟動後尚未讀到新的 Client.txt 日誌行
              </p>
            )}
          {health.level === "problem" && viewModel.lastSessionEvent && (
            <p className="watcher-status__event">
              最近事件：{viewModel.lastSessionEvent.label}
            </p>
          )}
        </>
      )}
    </section>
  );
}
