import {
  formatSessionEventTime,
  type WatcherStatusViewModel,
} from "../app/watcherStatusView";

interface Props {
  viewModel: WatcherStatusViewModel;
  savedClientTxtPath: string;
  draftClientTxtPath: string;
}

export function WatcherStatusSection({
  viewModel,
  savedClientTxtPath,
  draftClientTxtPath,
}: Props) {
  const pathDirty = draftClientTxtPath !== savedClientTxtPath;
  const showSavedPath =
    savedClientTxtPath.trim().length > 0 || viewModel.state === "notConfigured";

  return (
    <section
      className={`watcher-status watcher-status--${viewModel.severity}`}
      aria-live="polite"
    >
      <div className="watcher-status__header">
        <span className="watcher-status__badge">{viewModel.label}</span>
      </div>
      <p className="watcher-status__action">{viewModel.suggestedAction}</p>
      {viewModel.detailMessage && (
        <p className="watcher-status__detail">{viewModel.detailMessage}</p>
      )}
      {showSavedPath && (
        <p className="watcher-status__path">
          <span className="watcher-status__path-label">目前路徑</span>
          {savedClientTxtPath.trim() ? (
            <code>{savedClientTxtPath}</code>
          ) : (
            <span className="watcher-status__path-empty">（未設定）</span>
          )}
        </p>
      )}
      {pathDirty && (
        <p className="watcher-status__draft-hint">
          路徑已修改，儲存設定後才會重新啟動監聽。
        </p>
      )}
      <p className="watcher-status__event">
        <span className="watcher-status__event-label">本次啟動最近事件</span>
        {viewModel.lastSessionEvent ? (
          <>
            {viewModel.lastSessionEvent.label}
            <span className="watcher-status__event-time">
              {formatSessionEventTime(viewModel.lastSessionEvent.timestamp)}
            </span>
          </>
        ) : (
          <span className="watcher-status__event-empty">尚未讀到區域或角色事件</span>
        )}
      </p>
      <p className="watcher-status__footnote">
        最近事件只代表 overlay 本次啟動後解析到的日誌，不代表遊戲目前所在區域或程序是否仍在執行。
      </p>
    </section>
  );
}
