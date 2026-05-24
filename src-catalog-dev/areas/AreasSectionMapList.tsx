import type { AreaMapNode, AreaSectionNode } from "./areasSections";

interface Props {
  sections: AreaSectionNode[];
  selectedId: string;
  onSelect: (area: AreaMapNode) => void;
}

export function AreasSectionMapList({ sections, selectedId, onSelect }: Props) {
  if (sections.length === 0) {
    return <p className="catalog-dev-muted">No matching maps.</p>;
  }

  return (
    <div className="catalog-dev-section-list" role="tree">
      {sections.map((section) => (
        <section className="catalog-dev-section" key={section.id}>
          <h2>{section.name}</h2>
          <div className="catalog-dev-map-list">
            {section.maps.map((area) => (
              <button
                className={
                  area.id === selectedId
                    ? "catalog-dev-map-row catalog-dev-map-row--selected"
                    : "catalog-dev-map-row"
                }
                key={area.id}
                onClick={() => onSelect(area)}
                type="button"
              >
                <span className="catalog-dev-map-row__order">
                  {area.order.toString().padStart(2, "0")}
                </span>
                <span className="catalog-dev-map-row__name">{area.name}</span>
                <span className="catalog-dev-map-row__kind">{area.kind}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
