import { useEffect, useState } from "react";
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
  emptyLabel = "（未選）",
  placeholder = "搜尋…",
  modalTitle,
  emptyMessage,
  requireSelection = false,
}: EditableMultiSelectFieldProps) {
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
      : emptyLabel;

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
          編輯
        </button>
      </div>
      <SelectionModal
        open={open}
        title={modalTitle ?? `編輯${label}`}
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
          placeholder={placeholder}
          emptyMessage={emptyMessage}
        />
      </SelectionModal>
    </div>
  );
}
