import { useEffect, useState } from "react";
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
      <span className="bd-label bd-editable-field-label">{label}</span>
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
        />
      </SelectionModal>
    </div>
  );
}
