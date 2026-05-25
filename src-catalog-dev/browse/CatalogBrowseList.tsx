import type { CatalogDevBrowseEntry } from "../../src/types";

interface BrowseGroup {
  key: string;
  label: string;
  depth: number;
  children: BrowseGroup[];
  entries: CatalogDevBrowseEntry[];
}

function entryGroupPath(entry: CatalogDevBrowseEntry): string[] {
  if (entry.groupPath?.length) {
    return entry.groupPath;
  }
  return [entry.sectionLabel ?? entry.sectionId ?? "—"];
}

function getOrCreateGroup(groups: BrowseGroup[], key: string, label: string, depth: number) {
  let group = groups.find((candidate) => candidate.key === key);
  if (!group) {
    group = { key, label, depth, children: [], entries: [] };
    groups.push(group);
  }
  return group;
}

function groupEntries(entries: CatalogDevBrowseEntry[]): BrowseGroup[] {
  const roots: BrowseGroup[] = [];
  for (const entry of entries) {
    let level = roots;
    let key = "";
    const path = entryGroupPath(entry);
    for (const [index, label] of path.entries()) {
      key = `${key}/${label}`;
      const group = getOrCreateGroup(level, key, label, index);
      if (index === path.length - 1) {
        group.entries.push(entry);
      }
      level = group.children;
    }
  }
  return roots;
}

function groupEntryCount(group: BrowseGroup): number {
  return (
    group.entries.length +
    group.children.reduce((total, child) => total + groupEntryCount(child), 0)
  );
}

function EntryButton({
  entry,
  selectedId,
  onSelect,
}: {
  entry: CatalogDevBrowseEntry;
  selectedId: string;
  onSelect: (entry: CatalogDevBrowseEntry) => void;
}) {
  return (
    <li>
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
          {entry.isTown ? "Town · " : ""}
          {entry.displayName}
          {entry.pending ? " !" : ""}
        </span>
        {entry.subtitle ? <span className="catalog-dev-browse-item-sub">{entry.subtitle}</span> : null}
      </button>
    </li>
  );
}

function BrowseGroupView({
  group,
  selectedId,
  onSelect,
}: {
  group: BrowseGroup;
  selectedId: string;
  onSelect: (entry: CatalogDevBrowseEntry) => void;
}) {
  const count = groupEntryCount(group);
  const openByDefault = group.depth === 0;

  return (
    <details className={`catalog-dev-browse-section depth-${group.depth}`} open={openByDefault}>
      <summary className="catalog-dev-browse-section-title">
        <span>{group.label}</span>
        <span className="catalog-dev-browse-section-count">{count}</span>
      </summary>
      {group.children.length > 0 ? (
        <div className="catalog-dev-browse-children">
          {group.children.map((child) => (
            <BrowseGroupView
              key={child.key}
              group={child}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </div>
      ) : null}
      {group.entries.length > 0 ? (
        <ul>
          {group.entries.map((entry) => (
            <EntryButton
              key={`${group.key}:${entry.id}:${entry.isTown ? "town" : "entry"}`}
              entry={entry}
              selectedId={selectedId}
              onSelect={onSelect}
            />
          ))}
        </ul>
      ) : null}
    </details>
  );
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
        <BrowseGroupView
          key={group.key}
          group={group}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
