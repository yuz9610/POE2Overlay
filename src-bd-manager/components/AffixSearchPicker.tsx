import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AffixPickerOption } from "../gearCatalogUtils";

interface AffixSearchPickerProps {
  /** Catalog-flattened picker rows (label + opaque triple-key value). */
  options: AffixPickerOption[];
  /** Values already on the gear plan; excluded from the picker list. */
  excludedValues: readonly string[];
  /** Click handler — receives the picker row's opaque value. */
  onSelect: (value: string) => void;
  /** Close the inline picker without picking anything. */
  onCancel: () => void;
  /** Localized placeholder for the search box. */
  placeholder: string;
  /**
   * Message shown when the filtered + non-excluded list is empty (e.g. all
   * catalog affixes are already selected, or filter matches nothing).
   */
  emptyMessage: string;
}

/**
 * Inline affix search picker — single-pick UX modelled after
 * {@link GemSearchPicker}. The gear plan editor renders this in place of the
 * "+ Add" pill when the user is adding a new affix to the chain (I032-04
 * follow-up 7 redesign: card chain + add button, replacing the legacy
 * multi-select modal).
 *
 * The list is flat (no sub-tab grouping) because labels already carry the
 * `[基礎 後綴] …` prefix from {@link flatAffixPickerOptions}, so users can
 * scan by source-gen visually and search for any substring of label or
 * `modFamily`.
 */
export function AffixSearchPicker({
  options,
  excludedValues,
  onSelect,
  onCancel,
  placeholder,
  emptyMessage,
}: AffixSearchPickerProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");

  const excluded = useMemo(() => new Set(excludedValues), [excludedValues]);

  const filtered = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return options.filter((row) => {
      if (excluded.has(row.value)) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        row.label.toLowerCase().includes(query) ||
        row.option.modFamily.toLowerCase().includes(query) ||
        (row.option.template ?? "").toLowerCase().includes(query)
      );
    });
  }, [filter, options, excluded]);

  return (
    <div className="bd-affix-search-picker">
      <div className="bd-affix-search-picker-header">
        <input
          type="search"
          className="bd-multi-select-filter"
          placeholder={placeholder}
          value={filter}
          autoFocus
          onChange={(event) => setFilter(event.target.value)}
        />
        <button type="button" className="bd-btn-ghost" onClick={onCancel}>
          {t("modal.cancel")}
        </button>
      </div>
      <div className="bd-affix-search-picker-list">
        {filtered.length === 0 ? (
          <p className="bd-multi-select-empty">{emptyMessage}</p>
        ) : (
          <ul className="bd-affix-search-picker-options">
            {filtered.map((row) => (
              <li key={row.value}>
                <button
                  type="button"
                  className="bd-affix-search-option"
                  onClick={() => onSelect(row.value)}
                >
                  <span className="bd-affix-search-option-name">
                    {row.label}
                  </span>
                  <span className="bd-affix-search-option-sub">
                    {row.option.modFamily}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
