import type { CatalogDevBrowseEntry } from "../../src/types";

interface SectionGroup {
  sectionId: string;
  sectionLabel: string;
  entries: CatalogDevBrowseEntry[];
}

function groupEntries(entries: CatalogDevBrowseEntry[]): SectionGroup[] {
  const groups = new Map<string, SectionGroup>();
  for (const entry of entries) {
    const sectionId = entry.sectionId ?? "—";
    const sectionLabel = entry.sectionLabel ?? sectionId;
    const bucket =
      groups.get(sectionId) ??
      ({
        sectionId,
        sectionLabel,
        entries: [],
      } satisfies SectionGroup);
    bucket.entries.push(entry);
    groups.set(sectionId, bucket);
  }
  return [...groups.values()];
}

interface Props {
  entries: CatalogDevBrowseEntry[];
  selectedId: string;
  onSelect: (entry: CatalogDevBrowseEntry) => void;
}

export function CatalogBrowseList({ entries, selectedId, onSelect }: Props) {
  const groups = groupEntries(entries);

  if (entries.length === 0) {
    return <p className="catalog-dev-muted">No entries in this domain.</p>;
  }

  return (
    <div className="catalog-dev-browse-list">
      {groups.map((group) => (
        <section key={group.sectionId} className="catalog-dev-browse-section">
          <h3 className="catalog-dev-browse-section-title">{group.sectionLabel}</h3>
          <ul>
            {group.entries.map((entry) => (
              <li key={`${group.sectionId}:${entry.id}:${entry.isTown ? "town" : "map"}`}>
                <button
                  type="button"
                  className={
                    selectedId === entry.id
                      ? "catalog-dev-browse-item catalog-dev-browse-item--selected"
                      : "catalog-dev-browse-item"
                  }
                  onClick={() => onSelect(entry)}
                >
                  <span className="catalog-dev-browse-item-title">
                    {entry.isTown ? "🏘 " : ""}
                    {entry.displayName}
                    {entry.pending ? " ⚠" : ""}
                  </span>
                  {entry.subtitle ? (
                    <span className="catalog-dev-browse-item-sub">{entry.subtitle}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
