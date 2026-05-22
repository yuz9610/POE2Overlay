import type { ReactNode } from "react";

interface EditModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onConfirm: () => void;
  children: ReactNode;
  confirmDisabled?: boolean;
  confirmLabel?: string;
  showFooter?: boolean;
}

export function EditModal({
  open,
  title,
  onClose,
  onConfirm,
  children,
  confirmDisabled = false,
  confirmLabel = "確定",
  showFooter = true,
}: EditModalProps) {
  if (!open) {
    return null;
  }

  return (
    <div className="bd-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="bd-modal bd-modal--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bd-edit-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="bd-modal-header">
          <h3 id="bd-edit-modal-title">{title}</h3>
          <button type="button" className="bd-btn-ghost" onClick={onClose}>
            取消
          </button>
        </div>
        <div className="bd-modal-body">{children}</div>
        {showFooter && (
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
        )}
      </div>
    </div>
  );
}
