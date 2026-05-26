import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDragReorder } from "./useDragReorder";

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
  /**
   * Enable HTML5 native drag-and-drop reordering of selected chips
   * (I032-04 follow-up 7 P4). Defaults to `true`. Disabled automatically
   * by `showSelectedChips={false}` since there are no chips to drag.
   */
  reorderable?: boolean;
  /**
   * Whether to render the selected-items chip row at the bottom of the
   * picker. Default `true` for backward compatibility (base picker etc.).
   *
   * The affix picker passes `false` since the gear plan view renders
   * selected affixes as draggable cards **outside** the modal — the cards
   * are the source of truth for ordering, so duplicating them as chips
   * inside the modal would be confusing.
   */
  showSelectedChips?: boolean;
}

export function MultiSelect({
  options,
  selected,
  onChange,
  placeholder,
  emptyMessage,
  reorderable = true,
  showSelectedChips = true,
}: MultiSelectProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t("multiSelect.placeholder");
  const resolvedEmpty = emptyMessage ?? t("multiSelect.emptyMessage");
  const [filter, setFilter] = useState("");

  const { dragIndex, dropTargetIndex, getDragHandleProps, getDragStyle } =
    useDragReorder<string, HTMLDivElement>(selected, onChange);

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
      {showSelectedChips && selected.length > 0 && (
        <div className="bd-chip-row">
          {selected.map((value, index) => {
            const label =
              options.find((option) => option.value === value)?.label ?? value;
            const isDragging = dragIndex === index;
            const isDropTarget =
              dragIndex !== null && dropTargetIndex === index && dragIndex !== index;
            const dragProps = reorderable ? getDragHandleProps(index) : null;
            return (
              <div
                key={value}
                className={[
                  "bd-chip",
                  reorderable ? "bd-chip--draggable" : "",
                  isDragging ? "bd-chip--dragging" : "",
                  isDropTarget ? "bd-chip--drop-target" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                {...(dragProps ?? {})}
                style={reorderable ? getDragStyle(index) : undefined}
                aria-grabbed={reorderable ? isDragging : undefined}
              >
                <span className="bd-chip-label">{label}</span>
                <button
                  type="button"
                  draggable={false}
                  className="bd-chip-remove"
                  aria-label={t("multiSelect.removeChip", "Remove")}
                  onClick={() => toggle(value)}
                  onMouseDown={(event) => {
                    // Stop the chip's draggable from claiming the mousedown,
                    // so the user can click × without kicking off a drag.
                    event.stopPropagation();
                  }}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
