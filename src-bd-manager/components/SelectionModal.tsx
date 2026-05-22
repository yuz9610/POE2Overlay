import type { ReactNode } from "react";

interface SelectionModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onConfirm: () => void;
  children: ReactNode;
  confirmLabel?: string;
  confirmDisabled?: boolean;
}

export function SelectionModal({
  open,
  title,
  onClose,
  onConfirm,
  children,
  confirmLabel = "確定",
  confirmDisabled = false,
}: SelectionModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      className="bd-modal-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="bd-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bd-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="bd-modal-header">
          <h3 id="bd-modal-title">{title}</h3>
          <button type="button" className="bd-btn-ghost" onClick={onClose}>
            取消
          </button>
        </div>
        <div className="bd-modal-body">{children}</div>
        <div className="bd-modal-footer">
          <button type="button" className="bd-btn-secondary" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="bd-btn-primary"
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
