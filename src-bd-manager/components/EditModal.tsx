import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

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
  confirmLabel,
  showFooter = true,
}: EditModalProps) {
  const { t } = useTranslation();
  const cancelLabel = t("modal.cancel");
  const resolvedConfirmLabel = confirmLabel ?? t("modal.confirmDefault");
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
            {cancelLabel}
          </button>
        </div>
        <div className="bd-modal-body">{children}</div>
        {showFooter && (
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
        )}
      </div>
    </div>
  );
}
