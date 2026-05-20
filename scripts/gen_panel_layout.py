from pathlib import Path

text = Path("src/App.tsx").read_text(encoding="utf-8")
body = "\n".join(text.splitlines()[103:545])
replacements = [
    ("PanelKey", "CardPanelKey"),
    ("PANEL_MIN_HEIGHT", "CARD_PANEL_MIN_HEIGHT"),
    ("type PanelFitMode", "type CardPanelFitMode"),
    ("function panelDesiredHeight", "function cardPanelDesiredHeight"),
    ("panelDesiredHeight(", "cardPanelDesiredHeight("),
    ("defaultPanelExpandToggles()", "defaultCardPanelExpandToggles()"),
    ("function measurePanelNaturalHeight", "function measureCardPanelNaturalHeight"),
    ("measurePanelNaturalHeight(", "measureCardPanelNaturalHeight("),
    ("function measureDesiredPanelHeights", "export function measureDesiredCardPanelHeights"),
    ("function allocatePanelHeights", "export function allocateCardPanelHeights"),
    ("function computeSeparatorDragLimits", "export function computeCardSeparatorDragLimits"),
    ("function applySeparatorDragDelta", "export function applyCardSeparatorDragDelta"),
    ("mode: PanelFitMode", "mode: CardPanelFitMode"),
]
for old, new in replacements:
    body = body.replace(old, new)

header = """import type { CardPanelKey, CardPanelFitMode } from "./types";
import { defaultCardPanelExpandToggles } from "./storage";

export const CARD_PANEL_MIN_HEIGHT = 78;

"""

Path("src/cards/panelLayout.ts").write_text(header + body, encoding="utf-8")
print("written")
