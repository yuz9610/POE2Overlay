import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GemIndex } from "../../src/utils/gemIndex";
import {
  buildGemPickerOptions,
  gemDisplayForSlug,
  gemKindLabel,
  groupedGemOptions,
  type GemPickerKind,
  type GemPickerOption,
} from "../gemPickerOptions";

interface GemSearchPickerProps {
  gemIndex: GemIndex | null;
  onSelect: (slug: string) => void;
  onCancel: () => void;
  allowedKinds?: readonly GemPickerKind[];
  initialSlug?: string;
  selectedSlug?: string;
}

function matchesQuery(
  option: GemPickerOption,
  query: string,
  kindLabelLookup: (kind: GemPickerKind) => string,
): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return true;
  }
  return (
    option.slug.toLowerCase().includes(normalized) ||
    option.displayName.toLowerCase().includes(normalized) ||
    kindLabelLookup(option.kind).toLowerCase().includes(normalized)
  );
}

function initialFilter(
  gemIndex: GemIndex | null,
  initialSlug: string | undefined,
): string {
  if (!initialSlug) {
    return "";
  }
  return gemDisplayForSlug(gemIndex, initialSlug);
}

export function GemSearchPicker({
  gemIndex,
  onSelect,
  onCancel,
  allowedKinds,
  initialSlug,
  selectedSlug,
}: GemSearchPickerProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState(() =>
    initialFilter(gemIndex, initialSlug),
  );

  useEffect(() => {
    setFilter(initialFilter(gemIndex, initialSlug));
  }, [gemIndex, initialSlug]);

  const options = useMemo(() => {
    const all = gemIndex ? buildGemPickerOptions(gemIndex) : [];
    if (!allowedKinds || allowedKinds.length === 0) {
      return all;
    }
    const allowed = new Set(allowedKinds);
    return all.filter((option) => allowed.has(option.kind));
  }, [allowedKinds, gemIndex]);

  const filtered = useMemo(
    () =>
      options.filter((option) =>
        matchesQuery(option, filter, (kind) => gemKindLabel(kind, t)),
      ),
    [filter, options, t],
  );
  const grouped = groupedGemOptions(filtered, t);

  return (
    <div className="bd-gem-search-picker">
      <div className="bd-gem-search-picker-header">
        <input
          type="search"
          className="bd-multi-select-filter"
          placeholder={t("skills.pickerSearch")}
          value={filter}
          autoFocus
          onChange={(event) => setFilter(event.target.value)}
        />
        <button type="button" className="bd-btn-ghost" onClick={onCancel}>
          {t("skills.cancel")}
        </button>
      </div>
      <div className="bd-gem-search-picker-list">
        {!gemIndex ? (
          <p className="bd-multi-select-empty">{t("skills.pickerLoading")}</p>
        ) : grouped.length === 0 ? (
          <p className="bd-multi-select-empty">{t("skills.pickerEmpty")}</p>
        ) : (
          grouped.map((group) => (
            <div key={group.kind} className="bd-gem-search-group">
              <p className="bd-gem-search-group-title">{group.label}</p>
              <ul className="bd-gem-search-group-list">
                {group.items.map((option) => (
                  <li key={option.slug}>
                    <button
                      type="button"
                      className={
                        option.slug === selectedSlug
                          ? "bd-gem-search-option bd-gem-search-option--selected"
                          : "bd-gem-search-option"
                      }
                      onClick={() => onSelect(option.slug)}
                    >
                      <span className="bd-gem-search-option-name">
                        {option.displayName}
                      </span>
                      <span className="bd-gem-search-option-sub">
                        {option.slug}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
