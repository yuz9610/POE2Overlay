import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MultiSelect, type MultiSelectOption } from "./MultiSelect";
import { SelectionModal } from "./SelectionModal";

interface EditableMultiSelectFieldProps {
  label: string;
  selected: string[];
  options: MultiSelectOption[];
  onChange: (selected: string[]) => void;
  separator?: string;
  emptyLabel?: string;
  placeholder?: string;
  modalTitle?: string;
  emptyMessage?: string;
  requireSelection?: boolean;
  /**
   * Forwarded to the inner `MultiSelect`. Default `true`. Set `false` when
   * the parent renders its own (richer) representation of the selection
   * outside the modal — e.g. the gear-plan editor renders selected affixes
   * as inline draggable cards, so the modal's chip row would just duplicate
   * them.
   */
  showSelectedChips?: boolean;
  /** Optional node beside the field label (e.g. conversion status badge). */
  labelExtra?: ReactNode;
}

export function EditableMultiSelectField({
  label,
  selected,
  options,
  onChange,
  separator = "，",
  emptyLabel,
  placeholder,
  modalTitle,
  emptyMessage,
  requireSelection = false,
  showSelectedChips = true,
  labelExtra,
}: EditableMultiSelectFieldProps) {
  const { t } = useTranslation();
  const resolvedEmptyLabel = emptyLabel ?? t("multiSelect.emptyValue");
  const resolvedPlaceholder = placeholder ?? t("multiSelect.placeholder");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(selected);

  useEffect(() => {
    if (!open) {
      setDraft(selected);
    }
  }, [open, selected]);

  const display =
    selected.length > 0
      ? selected
          .map(
            (value) =>
              options.find((option) => option.value === value)?.label ?? value,
          )
          .join(separator)
      : resolvedEmptyLabel;

  return (
    <div className="bd-editable-field">
      <span className="bd-label bd-editable-field-label">
        {label}
        {labelExtra}
      </span>
      <div className="bd-editable-field-row">
        <span className="bd-editable-field-value" title={display}>
          {display}
        </span>
        <button
          type="button"
          className="bd-btn-edit"
          onClick={() => setOpen(true)}
        >
          {t("multiSelect.edit")}
        </button>
      </div>
      <SelectionModal
        open={open}
        title={modalTitle ?? t("multiSelect.modalTitleFormat", { label })}
        onClose={() => setOpen(false)}
        onConfirm={() => {
          onChange(draft);
          setOpen(false);
        }}
        confirmDisabled={requireSelection && draft.length === 0}
      >
        <MultiSelect
          options={options}
          selected={draft}
          onChange={setDraft}
          placeholder={resolvedPlaceholder}
          emptyMessage={emptyMessage}
          showSelectedChips={showSelectedChips}
        />
      </SelectionModal>
    </div>
  );
}
