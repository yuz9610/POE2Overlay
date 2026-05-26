import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

export interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder?: string;
  emptyMessage?: string;
}

export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder,
  emptyMessage,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t("multiSelect.placeholder");
  const resolvedEmpty = emptyMessage ?? t("multiSelect.emptyMessage");
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) {
      return options;
    }
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(query) ||
        option.value.toLowerCase().includes(query),
    );
  }, [filter, options]);

  const toggle = (value: string) => {
    if (selected.includes(value)) {
      onChange(selected.filter((item) => item !== value));
      return;
    }
    onChange([...selected, value]);
  };

  return (
    <div className="bd-multi-select">
      <input
        type="search"
        className="bd-multi-select-filter"
        placeholder={resolvedPlaceholder}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      <div className="bd-multi-select-list">
        {filtered.length === 0 ? (
          <p className="bd-multi-select-empty">{resolvedEmpty}</p>
        ) : (
          filtered.map((option) => (
            <label key={option.value} className="bd-multi-select-item">
              <input
                type="checkbox"
                checked={selected.includes(option.value)}
                onChange={() => toggle(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))
        )}
      </div>
      {selected.length > 0 && (
        <div className="bd-chip-row">
          {selected.map((value) => {
            const label =
              options.find((option) => option.value === value)?.label ?? value;
            return (
              <button
                key={value}
                type="button"
                className="bd-chip"
                onClick={() => toggle(value)}
              >
                {label} ×
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
