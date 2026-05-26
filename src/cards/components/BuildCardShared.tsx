import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { BuildInfo, CharacterInfo } from "../../types";
import { PanelChromeActions } from "./PanelChromeActions";

export function BuildCardHeader({
  label,
  center,
  headerMeta,
  expandOn,
  onToggleExpand,
  onCollapse,
  showActions = true,
}: {
  label: string;
  center?: ReactNode;
  headerMeta?: ReactNode;
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
  showActions?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="build-card__header">
      <span className="build-card__badge">{label}</span>
      {center ? (
        <span className="build-card__header-center">{center}</span>
      ) : (
        <span className="build-card__header-center" aria-hidden="true" />
      )}
      <div className="build-card__header-meta">
        {headerMeta}
        {showActions && onCollapse && (
          <PanelChromeActions
            expandOn={expandOn}
            onToggleExpand={onToggleExpand}
            onCollapse={onCollapse}
            collapseTitle={t("cards.chromeCollapse", { label })}
          />
        )}
      </div>
    </div>
  );
}

export function CollapsedBuildCard({
  className,
  onExpand,
  children,
}: {
  className: string;
  onExpand: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`${className} build-card--collapsed`}
      onClick={onExpand}
    >
      {children}
    </button>
  );
}

export interface BuildCardProps {
  build: BuildInfo;
  character?: CharacterInfo | null;
  collapsed?: boolean;
  onExpand?: () => void;
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
}
