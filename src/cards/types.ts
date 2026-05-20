export type CardPanelKey =
  | "area"
  | "equipment"
  | "transition"
  | "skills"
  | "passives"
  | "collection";

export const ALL_CARD_PANEL_KEYS: CardPanelKey[] = [
  "area",
  "equipment",
  "transition",
  "skills",
  "passives",
  "collection",
];

export const DEFAULT_CARD_PANEL_HEIGHTS: Record<CardPanelKey, number> = {
  area: 220,
  equipment: 150,
  transition: 220,
  skills: 170,
  passives: 130,
  collection: 220,
};

export type CardPanelFitMode = "auto" | "expand-new" | "preserve";
