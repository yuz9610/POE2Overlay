import { useTranslation } from "react-i18next";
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
  const { t } = useTranslation();
  const pathDirty = draftClientTxtPath !== savedClientTxtPath;

  const healthBadge = health.isStale
    ? t("watcher.health.stale.label")
    : t(`watcher.health.${health.state}.label`);
  const sessionEventLabel = (() => {
    const event = viewModel.lastSessionEvent;
    if (!event) {
      return null;
    }
    if (event.kind === "area") {
      return t("watcher.sessionLabel.area", { area: event.area });
    }
    return t("watcher.sessionLabel.character", {
      name: event.name,
      className: event.className,
      level: event.level,
    });
  })();
  const stateAction = viewModel.isStale
    ? t("watcher.state.stale.action")
    : t(`watcher.state.${viewModel.state}.action`);

  return (
    <section
      className={`watcher-status watcher-status--${health.level}`}
      aria-live="polite"
    >
      <div className="watcher-status__header">
        <span className="watcher-status__title">{t("watcher.sectionTitle")}</span>
        <span className="watcher-status__badge">{healthBadge}</span>
      </div>

      {health.level === "healthy" ? (
        <p className="watcher-status__summary">{t("watcher.healthyMessage")}</p>
      ) : (
        <>
          <p className="watcher-status__action">{stateAction}</p>
          {health.level === "problem" && viewModel.detailMessage && (
            <p className="watcher-status__detail">{viewModel.detailMessage}</p>
          )}
          {pathDirty && (
            <p className="watcher-status__draft-hint">
              {t("watcher.pathDirtyHint")}
            </p>
          )}
          {health.level === "idle" &&
            viewModel.clientLogFreshness === "stale" &&
            sessionEventLabel && (
              <p className="watcher-status__event">
                {t("watcher.sessionEvent", { label: sessionEventLabel })}
              </p>
            )}
          {health.level === "idle" &&
            viewModel.clientLogFreshness === "none" && (
              <p className="watcher-status__event-empty">
                {t("watcher.sessionEmpty")}
              </p>
            )}
          {health.level === "problem" && sessionEventLabel && (
            <p className="watcher-status__event">
              {t("watcher.sessionEvent", { label: sessionEventLabel })}
            </p>
          )}
        </>
      )}
    </section>
  );
}
