import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GemIndex } from "../../src/utils/gemIndex";
import {
  buildGemPickerOptions,
  gemDisplayForEnglishName,
  gemKindLabel,
  groupedGemOptions,
  type GemPickerKind,
  type GemPickerOption,
} from "../gemPickerOptions";

interface GemSearchPickerProps {
  gemIndex: GemIndex | null;
  onSelect: (englishName: string) => void;
  onCancel: () => void;
  allowedKinds?: readonly GemPickerKind[];
  initialEnglishName?: string;
  selectedEnglishName?: string;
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
    option.englishName.toLowerCase().includes(normalized) ||
    option.displayName.toLowerCase().includes(normalized) ||
    kindLabelLookup(option.kind).toLowerCase().includes(normalized)
  );
}

function initialFilter(
  gemIndex: GemIndex | null,
  initialEnglishName: string | undefined,
): string {
  if (!initialEnglishName) {
    return "";
  }
  return gemDisplayForEnglishName(gemIndex, initialEnglishName);
}

export function GemSearchPicker({
  gemIndex,
  onSelect,
  onCancel,
  allowedKinds,
  initialEnglishName,
  selectedEnglishName,
}: GemSearchPickerProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState(() =>
    initialFilter(gemIndex, initialEnglishName),
  );

  useEffect(() => {
    setFilter(initialFilter(gemIndex, initialEnglishName));
  }, [gemIndex, initialEnglishName]);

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
                  <li key={option.englishName}>
                    <button
                      type="button"
                      className={
                        option.englishName === selectedEnglishName
                          ? "bd-gem-search-option bd-gem-search-option--selected"
                          : "bd-gem-search-option"
                      }
                      onClick={() => onSelect(option.englishName)}
                    >
                      <span className="bd-gem-search-option-name">
                        {option.displayName}
                      </span>
                      <span className="bd-gem-search-option-sub">
                        {option.englishName}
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
