import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  expandOn?: boolean;
  onToggleExpand?: () => void;
  onCollapse?: () => void;
  collapseTitle?: string;
  collapseLabel?: string;
  children?: ReactNode;
}

export function PanelChromeActions({
  expandOn = false,
  onToggleExpand,
  onCollapse,
  collapseTitle,
  collapseLabel = "×",
  children,
}: Props) {
  const { t } = useTranslation();
  const expandTitle = expandOn
    ? t("cards.panelChrome.expandActiveTitle")
    : t("cards.panelChrome.expandTitle");
  return (
    <>
      {children}
      {onToggleExpand && (
        <button
          type="button"
          className={
            expandOn
              ? "chrome-btn chrome-btn--subtle chrome-btn--expand-toggle is-active"
              : "chrome-btn chrome-btn--subtle chrome-btn--expand-toggle"
          }
          onClick={onToggleExpand}
          title={expandTitle}
          aria-label={expandTitle}
          aria-pressed={expandOn}
        >
          ⇵
        </button>
      )}
      {onCollapse && (
        <button
          type="button"
          className="chrome-btn chrome-btn--subtle"
          onClick={onCollapse}
          title={collapseTitle}
          aria-label={collapseTitle}
        >
          {collapseLabel}
        </button>
      )}
    </>
  );
}
