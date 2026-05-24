import type { AreaCatalogEntrySummary } from "../../src/types";

export interface AreaMapNode extends AreaCatalogEntrySummary {
  id: string;
  kind: "town" | "map";
}

export interface AreaSectionNode {
  id: string;
  name: string;
  sectionOrder: number;
  maps: AreaMapNode[];
}

function areaId(area: AreaCatalogEntrySummary) {
  return `${area.section}:${area.order}:${area.name}`;
}

export function buildAreaSections(areas: AreaCatalogEntrySummary[]): AreaSectionNode[] {
  const sections = new Map<string, AreaSectionNode>();
  const sorted = [...areas].sort(
    (left, right) =>
      left.sectionOrder - right.sectionOrder ||
      left.order - right.order ||
      left.name.localeCompare(right.name),
  );

  for (const area of sorted) {
    let section = sections.get(area.section);
    if (!section) {
      section = {
        id: `${area.sectionOrder}:${area.section}`,
        name: area.section,
        sectionOrder: area.sectionOrder,
        maps: [],
      };
      sections.set(area.section, section);
    }
    section.maps.push({
      ...area,
      id: areaId(area),
      kind: area.isTown ? "town" : "map",
    });
  }

  return [...sections.values()].sort(
    (left, right) => left.sectionOrder - right.sectionOrder,
  );
}
