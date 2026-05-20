import type { ReactNode } from "react";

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
          title={
            expandOn
              ? "已啟用：自動調整時優先展開"
              : "自動調整時優先展開"
          }
          aria-label={
            expandOn
              ? "已啟用：自動調整時優先展開"
              : "自動調整時優先展開"
          }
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
