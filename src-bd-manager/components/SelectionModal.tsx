import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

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
  confirmLabel,
  confirmDisabled = false,
}: SelectionModalProps) {
  const { t } = useTranslation();
  const cancelLabel = t("modal.cancel");
  const resolvedConfirmLabel = confirmLabel ?? t("modal.confirmDefault");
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
            {cancelLabel}
          </button>
        </div>
        <div className="bd-modal-body">{children}</div>
        <div className="bd-modal-footer">
          <button type="button" className="bd-btn-secondary" onClick={onClose}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="bd-btn-primary"
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {resolvedConfirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
